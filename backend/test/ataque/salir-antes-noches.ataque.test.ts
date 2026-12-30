import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { noche } from './apoyo-cierre';
import { cancelar, correr, cuerpo, descuadradas, mover, sinCambios } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { pagar, pago, turnos, ver } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, deshacer } from './apoyo-llegadas';
import { conPlan, gerentes, vaciarPlanes } from './apoyo-planes';
import { despedir, type Empleado, recepcionistas, vendida } from './apoyo-reservas';
import {
  niega,
  quienesSalen,
  type QuienesSalen,
  rutaSalida,
  salio,
  salir,
  sinFuga,
  sinSalir,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Irse antes (#102, ADR-0036): qué noches se quitan, repetir el pedido y usarlo para no pagar una penalidad. */
const CAMBIO = 'salida.cambio_la_cuenta';
const NADA = 'salida.nada_por_quitar';
let personal: Empleado[];
let jefa: Llamar;
let h: QuienesSalen;
const alguien = turnos(() => personal);
const valen = (noches: number) => `${120_000 * noches}.00`;
const irse = (llamar: Llamar, id: string, noches = 1, salida = dia(0)) =>
  llamar('PUT', `${rutaSalida(id)}/anticipada`, {
    salida,
    totalVisto: valen(noches),
    versionVista: 2,
  });
const de = (desde: number, hasta: number) => ({
  ...{ entrada: dia(desde), salida: dia(hasta), totalVisto: valen(hasta - desde) },
});
const intacto = (trabajo: () => Promise<void>) => sinSalir(() => sinCambios(trabajo));
interface Quedo {
  readonly salida: string;
  readonly noches: string[];
  readonly avisos: number;
  readonly version: number;
}
const quedo = async (id: string): Promise<Quedo> =>
  (
    await consultar<Quedo>(
      `SELECT salida::text, version,
              ARRAY(SELECT fecha::text FROM noches_reserva n WHERE n.reserva_id = $1::uuid ORDER BY 1) AS noches,
              (SELECT count(*)::int FROM plataforma.outbox
                WHERE tipo = 'folios.salida-anticipada' AND carga->>'reservaId' = $1::text) AS avisos
         FROM estadias WHERE reserva_id = $1::uuid`,
      [id],
    )
  )[0]!;
const alargar = async (id: string, habitacionId: string, [desde, hasta]: [number, number]) => {
  const { version: versionVista } = await quedo(id);
  const pedido = { versionVista, totalVisto: valen(hasta - desde) };
  const r = await mover(alguien(), id, cuerpo(habitacionId, [desde, hasta], pedido));
  expect(r.estado, r.texto).toBe(200);
};

usarIpsDesde(44800);
beforeAll(async () => {
  await limpiarTraslados();
  h = await quienesSalen(await como('dueno'), 30);
  personal = await recepcionistas(8);
  jefa = (await administradoras(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
  await vaciarPlanes();
});

describe('cuáles se quitan', () => {
  it('una que ya durmió, nunca; ni la primera; ni sin llegar, cancelada, cerrada o terminada', async () => {
    const [larga, hoy, sinLlegar, cancelada, terminada, cerrada] = [
      await h.debiendo(alguien(), de(-1, 3)),
      await h.debiendo(alguien(), de(0, 3)),
      await h.sinLlegada(alguien(), de(-1, 3)),
      await h.sinLlegada(alguien(), de(0, 3)),
      await h.debiendo(alguien()),
      await h.pagada(alguien()),
    ];
    await correr(larga.id, -3, 1);
    const error = { motivo: 'hotel', penalidadVista: '0.00' };
    const c = await alguien()('POST', `/api/v1/reservas/${cancelada.id}/cancelacion`, error);
    sinFuga(c, 200, 'cancelar');
    await correr(terminada.id, -2, -1);
    await salio(alguien(), cerrada.id);
    await intacto(async () => {
      for (const [n, salida] of [
        [1, -2],
        [2, -1],
        [5, 2],
      ] as const)
        niega(await irse(alguien(), larga.id, n, dia(salida)), 409, CAMBIO);
      niega(await irse(alguien(), hoy.id, 0, dia(0)), 409, CAMBIO);
      niega(await irse(alguien(), hoy.id, 0, dia(-1)), 409, CAMBIO);
      niega(await irse(alguien(), sinLlegar.id), 409, 'salida.sin_llegada');
      niega(await irse(alguien(), cancelada.id, 1, dia(1)), 404, 'folio.reserva_no_encontrada');
      niega(await irse(alguien(), cancelada.id, 3, dia(3)), 404, 'folio.reserva_no_encontrada');
      niega(await irse(alguien(), terminada.id, 1, dia(-2)), 409, NADA);
      niega(await irse(alguien(), cerrada.id, 0, dia(-1)), 409, 'folio.estadia_cerrada');
    });
    sinFuga(await irse(alguien(), larga.id, 3), 200, 'las tres que durmió');
    expect((await quedo(larga.id)).noches).toEqual([dia(-3), dia(-2), dia(-1)]);
  });

  it('quien llegó tarde paga las que se le guardaron y la de hoy', async () => {
    const { id } = await h.sinLlegada(alguien(), de(-1, 3));
    await alojada(alguien(), id);
    // De madrugada llegó en su primera noche: no se le guardó ninguna y debe solo esa.
    const deMadrugada = noche(0) === dia(-1);
    if (!deMadrugada) await intacto(async () => niega(await irse(alguien(), id), 409, CAMBIO));
    const [cuantas, salida] = deMadrugada ? [1, dia(0)] : [2, dia(1)];
    sinFuga(await irse(alguien(), id, cuantas, salida), 200, 'tarde');
    expect((await quedo(id)).noches).toEqual([dia(-1), dia(0)].slice(0, cuantas));
  });

  it('el mismo día: irse, check-out, deshacerlo y volver; esa noche no se vende otra vez', async () => {
    const { id, habitacionId } = await h.debiendo(alguien(), de(0, 4));
    sinFuga(await irse(alguien(), id, 1, dia(1)), 200, 'irse');
    niega(await salir(alguien(), id), 409, 'salida.saldo_pendiente');
    const todo = pago({ monto: valen(1), saldoVisto: valen(1) });
    sinFuga(await pagar(alguien(), id, todo), 200, 'pagar');
    const salidaId = await salio(alguien(), id);
    sinFuga(await irse(alguien(), id, 1, dia(1)), 200, 'repetido, ya cerrada');
    niega(await irse(alguien(), id, 0, dia(0)), 409, 'folio.estadia_cerrada');
    sinFuga(await volver(alguien(), id, salidaId), 200, 'deshacer');
    niega(await irse(alguien(), id, 0, dia(0)), 409, NADA);
    await salio(alguien(), id);
    const { p } = await vendida(alguien(), h.tipoId, { habitacionId, ...de(1, 3) });
    expect(p.reservaId).toBeTruthy();
    expect((await quedo(id)).avisos).toBe(1);
    expect(await descuadradas()).toBe(0);
  });
});

describe('repetir el pedido', () => {
  it('seguido, después del check-out y después de deshacerlo: un solo aviso', async () => {
    const { id } = await h.debiendo(alguien(), de(-1, 3));
    const primera = await irse(alguien(), id);
    sinFuga(primera, 200, 'primera');
    expect((await irse(alguien(), id)).json).toEqual(primera.json);
    sinFuga(await pagar(alguien(), id, pago({ monto: valen(1), saldoVisto: valen(1) })), 200, 'p');
    const salidaId = await salio(alguien(), id);
    sinFuga(await irse(alguien(), id), 200, 'cerrada');
    sinFuga(await volver(alguien(), id, salidaId), 200, 'deshacer');
    sinFuga(await irse(alguien(), id), 200, 'reabierta');
    expect(await quedo(id)).toMatchObject({ avisos: 1, noches: [dia(-1)] });
  });

  it('un reintento viejo no vuelve a quitar las noches que después se le alargaron', async () => {
    const { id, habitacionId } = await h.debiendo(alguien(), de(-1, 3));
    sinFuga(await irse(alguien(), id), 200, 'por error');
    await alargar(id, habitacionId, [-1, 3]);
    niega(await irse(alguien(), id), 409, CAMBIO);
    expect(await quedo(id)).toMatchObject({ avisos: 1, salida: dia(3) });
  });
});

describe('para no pagar lo que cuesta cancelar', () => {
  it('llegar, irse antes, deshacer la llegada y cancelar no baja la penalidad', async () => {
    const [g] = await gerentes(1);
    const { planId } = await conPlan(g!.llamar, {
      ...{ suplemento: null, descuento: 10, noReembolsable: true },
    });
    const largo = { ...de(0, 5), planId, totalVisto: '540000.00' };
    const penalidad = async (id: string) => {
      const r = await alguien()('GET', `/api/v1/reservas/${id}/cancelacion`);
      const opciones = r.json?.opciones as { motivo: string; penalidad: string }[];
      return opciones.find((o) => o.motivo === 'huesped')?.penalidad;
    };
    const { id, habitacionId } = await h.sinLlegada(alguien(), largo);
    expect(await penalidad(id)).toBe('108000.00');
    const menos = cuerpo(habitacionId, [0, 1], { totalVisto: '108000.00' });
    expect((await mover(alguien(), id, menos)).json?.codigo).toBe('reserva.quitar_noches_cuesta');
    const llegadaId = await alojada(alguien(), id);
    const antes = { salida: dia(1), totalVisto: '108000.00', versionVista: 2 };
    sinFuga(await alguien()('PUT', `${rutaSalida(id)}/anticipada`, antes), 200, 'irse');
    niega(await deshacer(alguien(), id, llegadaId), 409, 'llegada.con_noches_quitadas');
    // El 20 % de una noche, y no el de las cinco que reservó.
    const barata = await cancelar(alguien(), id, '21600.00');
    expect(barata.estado, barata.texto).toBe(409);
  });

  it('en un plan no reembolsable cada noche que queda conserva su precio', async () => {
    const [g] = await gerentes(1);
    const { planId } = await conPlan(g!.llamar, {
      ...{ suplemento: null, descuento: 10, noReembolsable: true },
    });
    const p = { ...de(-1, 3), planId, totalVisto: '432000.00' };
    const { id } = await h.debiendo(alguien(), p);
    niega(await irse(alguien(), id), 409, CAMBIO);
    const justo = { salida: dia(0), totalVisto: '108000.00', versionVista: 2 };
    sinFuga(await alguien()('PUT', `${rutaSalida(id)}/anticipada`, justo), 200, 'con plan');
    expect((await ver(alguien(), id)).json?.saldo).toBe('108000.00');
    sinFuga(await salir(jefa, id), 409, 'debe');
  });
});

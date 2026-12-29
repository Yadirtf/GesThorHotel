import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cancelar, condiciones, correr, cuerpo, mover } from './apoyo-cambios';
import { turnos, ver as verFolio } from './apoyo-folios';
import { crear, habitaciones, pedidoGrupo } from './apoyo-grupos';
import { dia } from './apoyo-disponibilidad';
import { consultar, limpio } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, deshacer, limpias, llegar, pedido } from './apoyo-llegadas';
import { despedir, type Empleado, enVenta, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  conRoles,
  debe,
  deshacerPase,
  estadoDe,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  sinFuga,
  sinPasar,
  traslado,
  verTraslados,
} from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Antes de tiempo (#101): si lo que debe todavía puede bajar, no pasa. Y el grupo, por quien responde. */
const ESPERA = 'folio.aun_puede_cambiar';
let ana: Llamar;
/** Cancelar tiene tope por persona. */
const otra = turnos(() => personal);
let personal: Empleado[];
let jefa: Llamar;
let dueno: Llamar;
let h: HotelListo;
let empresa: string;

usarIpsDesde(34304);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  h = await hotelListo(dueno, 12);
  personal = await recepcionistas(6);
  ana = personal[0]!.llamar;
  jefa = (await conRoles('administrador')).llamar;
  empresa = await fiada();
});
afterAll(async () => {
  await despedir();
  await condiciones(await como('dueno'), {});
  await limpiarTraslados();
});

const sinLlegar = () => h.reservada(ana, { companiaId: empresa });
const noLlego = (id: string, penalidadVista: string) =>
  otra()('POST', `${RESERVAS}/${id}/cancelacion`, { motivo: 'no-show', penalidadVista });

describe('sin check-in', () => {
  it('ni antes, ni en la estadía, ni recién terminada: hasta que ya no se pueda marcar que no llegó', async () => {
    const id = await sinLlegar();
    for (const [desde, hasta, firme] of [
      ...[[3, 5, 11] as const, [0, 2, 8] as const, [-1, 1, 7] as const, [-3, -1, 5] as const],
      ...[[-7, -5, 1] as const, [-7, 3, 4] as const, [-9, 0, 1] as const],
    ]) {
      await correr(id, desde, hasta);
      await sinPasar(async () => {
        for (const llamar of [ana, jefa])
          niega(await pasar(llamar, id, traslado(empresa)), 409, ESPERA, `${desde}/${hasta}`);
      });
      expect((await verTraslados(ana, id)).json?.desde).toBe(dia(firme));
    }
  });

  it('cuando ya es firme pasa, y ya nada la cancela ni le quita noches ni la da por no llegada', async () => {
    for (const [desde, hasta] of [
      [-8, -6],
      [-9, -1],
    ] as const) {
      const id = await sinLlegar();
      await correr(id, desde, hasta);
      const { saldo } = (await verFolio(ana, id)).json as { saldo: string };
      await pasada(ana, id, empresa, { saldoVisto: saldo });
      const [{ h: suya } = { h: '' }] = await consultar<{ h: string }>(
        'SELECT habitacion_id AS h FROM estadias WHERE reserva_id = $1',
        [id],
      );
      for (const motivo of ['huesped', 'hotel', 'no-show'])
        for (const penalidadVista of ['0.00', '48000.00']) {
          const c = { motivo, penalidadVista };
          sinFuga(await otra()('POST', `${RESERVAS}/${id}/cancelacion`, c), 409, motivo);
        }
      for (const llamar of [ana, jefa]) {
        for (const fechas of [
          [desde, hasta - 1],
          [desde + 1, hasta],
        ] as [number, number][])
          limpio(await mover(llamar, id, cuerpo(suya, fechas, { totalVisto: null })), 409, 'mover');
      }
      // La llegada que se olvidó anotar sí se anota (ADR-0035), y a la empresa no le cambia nada.
      const olvidada = pedido({ yaEstaba: true });
      sinFuga(await llegar(ana, id, olvidada), 200, 'olvidada');
      sinFuga(await deshacer(jefa, id, olvidada.llegadaId), 409, 'deshacerla');
      expect((await verFolio(ana, id)).json?.saldo).toBe('0.00');
    }
  });

  it('con el check-in deshecho vuelve a esperar', async () => {
    const { id, llegadaId } = await h.conLlegada(ana, { companiaId: empresa });
    sinFuga(await deshacer(ana, id, llegadaId), 200, 'deshacer el check-in');
    niega(await pasar(ana, id, traslado(empresa)), 409, ESPERA);
  });
});

describe('cancelada', () => {
  it('pasa solo la penalidad, y gratis no pasa nada', async () => {
    const id = await sinLlegar();
    const antes = (await debe(empresa))[0];
    sinFuga(await cancelar(otra(), id, '48000.00'), 200, 'cancelar');
    niega(await pasar(ana, id, traslado(empresa)), 409, 'folio.saldo_cambio');
    const p = await pasada(ana, id, empresa, { saldoVisto: '48000.00' });
    expect((await debe(empresa))[0] - antes).toBe(48_000);
    // Cancelarla otra vez, por otro motivo o como no llegada, no cambia lo cobrado.
    for (const motivo of ['hotel', 'no-show'])
      sinFuga(
        await jefa('POST', `${RESERVAS}/${id}/cancelacion`, { motivo, penalidadVista: '0.00' }),
        409,
        motivo,
      );
    sinFuga(await deshacerPase(jefa, id, p.trasladoId), 200, 'deshacer');
    const gratis = await sinLlegar();
    const hotel = { motivo: 'hotel', penalidadVista: '0.00' };
    sinFuga(await jefa('POST', `${RESERVAS}/${gratis}/cancelacion`, hotel), 200, 'por el hotel');
    for (const saldoVisto of ['240000.00', '48000.00', '1.00'])
      niega(
        await pasar(ana, gratis, traslado(empresa, { saldoVisto })),
        409,
        'folio.nada_por_pasar',
      );
  });

  it('no llegó: pasa su cobro y no revive', async () => {
    const id = await sinLlegar();
    await correr(id, -1, 1);
    sinFuga(await noLlego(id, '48000.00'), 200, 'no llegó');
    await pasada(ana, id, empresa, { saldoVisto: '48000.00' });
    expect((await llegar(jefa, id, pedido({ yaEstaba: true }))).estado).toBe(409);
    sinFuga(await noLlego(id, '48000.00'), 200, 'reintento');
    expect((await verFolio(ana, id)).json?.saldo).toBe('0.00');
  });
});

describe('de un grupo', () => {
  it('la paga la empresa del grupo, cada reserva por su lado, y nadie la cambia', async () => {
    const t = await enVenta(dueno, 2);
    await limpias(t.ids);
    const lista = habitaciones(t.tipoId, 2);
    const g = pedidoGrupo(lista, { entrada: dia(0), salida: dia(2), companiaId: empresa });
    sinFuga(await crear(ana, g), 201, 'grupo');
    const [una, dos] = lista.map((x) => x.reservaId) as [string, string];
    const antes = (await debe(empresa))[0];
    await alojada(ana, una);
    const ajena = await fiada();
    for (const llamar of [ana, jefa, dueno])
      niega(await pasar(llamar, una, traslado(ajena)), 409, 'folio.empresa_distinta');
    const p = await pasada(ana, una, empresa);
    // La otra del grupo no ha llegado, y el mismo id no la arrastra.
    niega(await pasar(ana, dos, traslado(empresa)), 409, ESPERA);
    niega(await pasar(ana, dos, p), 409, 'folio.id_en_uso');
    niega(await deshacerPase(jefa, dos, p.trasladoId), 404, 'folio.traslado_no_encontrado');
    expect((await debe(empresa))[0] - antes).toBe(240_000);
    sinFuga(await estadoDe(jefa, empresa), 200, 'estado de cuenta');
  });

  it('con una persona que responde no hay empresa: recepción no la inventa', async () => {
    const t = await enVenta(dueno, 2);
    await limpias(t.ids);
    const lista = habitaciones(t.tipoId, 2);
    sinFuga(await crear(ana, pedidoGrupo(lista, { entrada: dia(0), salida: dia(2) })), 201, 'g');
    await alojada(ana, lista[0]!.reservaId);
    niega(await pasar(otra(), lista[0]!.reservaId, traslado(empresa)), 403, 'folio.sin_empresa');
  });
});

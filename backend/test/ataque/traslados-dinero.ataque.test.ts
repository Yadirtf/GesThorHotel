import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anular } from './apoyo-anular';
import { cancelar, condiciones, cuerpo, mover } from './apoyo-cambios';
import { devolucion, devolver } from './apoyo-devolver';
import { pagar, pago, saldoDe, ver } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { deshacer } from './apoyo-llegadas';
import { consumido, repartida, repartir, saldos } from './apoyo-repartos';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  conRoles,
  debe,
  deshacerPase,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  sinFuga,
  sinSobras,
  traslado,
} from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** En cualquier orden (#101): la empresa nunca debe más de lo que falta ni la cuenta queda a favor con su dinero. */
const PRIMERO_DESHACER = 'folio.deshacer_traslado';
let ana: Llamar;
let jefa: Llamar;
let h: HotelListo;
let empresa: string;

usarIpsDesde(34048);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  h = await hotelListo(dueno, 14);
  ana = (await conRoles('recepcion')).llamar;
  jefa = (await conRoles('administrador')).llamar;
  empresa = await fiada();
});
afterAll(async () => {
  await despedir();
  await condiciones(await como('dueno'), {});
  await limpiarTraslados();
});

const deEmpresa = () => h.conLlegada(ana, { companiaId: empresa });

describe('con algo pasado', () => {
  it('ni se anula el consumo, ni se baja su parte, ni se deshace el check-in', async () => {
    const { id, llegadaId } = await deEmpresa();
    const agua = await consumido(ana, id);
    const p = await pasada(ana, id, empresa, { saldoVisto: '245000.00' });
    for (const llamar of [ana, jefa]) {
      niega(await anular(llamar, id, 'consumos', agua), 409, PRIMERO_DESHACER);
      niega(await repartir(llamar, id, 0, [agua, 0, 100]), 409, PRIMERO_DESHACER);
      niega(await repartir(llamar, id, 0, [null, 99, 1]), 409, PRIMERO_DESHACER);
      niega(await repartir(llamar, id, 0, [null, 0, 0, 0, 0, 100]), 409, PRIMERO_DESHACER);
      niega(await deshacer(llamar, id, llegadaId), 409, 'llegada.saldo_trasladado');
      expect([403, 409]).toContain((await cancelar(llamar, id)).estado);
    }
    expect(await saldoDe(ana, id)).toBe('0.00');
    // De la caja tampoco sale nada: no hay nada a favor.
    const saca = devolucion({ monto: '1.00', aFavorVisto: '1.00' });
    niega(await devolver(jefa, id, saca), 409, 'folio.a_favor_cambio');
    // Pagar lo que ya debe la empresa tampoco: no falta nada.
    const doble = pago({ monto: '1.00', saldoVisto: '245000.00' });
    niega(await pagar(ana, id, doble), 409, 'folio.saldo_cambio');
    sinFuga(await deshacerPase(jefa, id, p.trasladoId), 200, 'deshacer');
    sinFuga(await anular(ana, id, 'consumos', agua), 200, 'ya se puede');
  });

  it('no se acorta ni se cambia de habitación; alargarla deja lo nuevo por cobrar y se pasa aparte', async () => {
    const { id } = await deEmpresa();
    await pasada(ana, id, empresa);
    const suya = h.ids[h.ids.length - 1]!;
    for (const [habitacion, hasta] of [
      ...[[suya, 2] as const, [suya, 1] as const, [suya, 3] as const],
    ])
      sinFuga(await mover(jefa, id, cuerpo(habitacion, [0, hasta], { versionVista: 2 })), 409, '');
    const [{ habitacionId } = { habitacionId: '' }] = await consultar<{ habitacionId: string }>(
      'SELECT habitacion_id AS "habitacionId" FROM estadias WHERE reserva_id = $1',
      [id],
    );
    for (const corto of [
      [0, 1],
      [1, 2],
    ] as const)
      sinFuga(
        await mover(
          jefa,
          id,
          cuerpo(habitacionId, [...corto], { versionVista: 2, totalVisto: null }),
        ),
        409,
        'acortar',
      );
    const larga = cuerpo(habitacionId, [0, 3], { versionVista: 2, totalVisto: '360000.00' });
    sinFuga(await mover(ana, id, larga), 200, 'alargar');
    expect(await saldoDe(ana, id)).toBe('120000.00');
    await pasada(ana, id, empresa, { saldoVisto: '120000.00' });
    // Y volver a las fechas de antes ya no se puede.
    const vuelta = cuerpo(habitacionId, [0, 2], { versionVista: 3, totalVisto: '240000.00' });
    niega(await mover(jefa, id, vuelta), 409, 'reserva.ya_llego');
    await sinSobras(ana, id);
  });

  it('dividida: cada cuenta se pasa entera y lo que bajaría a la pasada se niega', async () => {
    const { id } = await deEmpresa();
    await repartida(ana, id, 0, [null, 33, 33, 34]);
    const [una, dos, tres] = saldos(await ver(ana, id)) as [number, number, number];
    for (const [cuenta, saldo] of [una, dos].entries())
      await pasada(ana, id, empresa, { cuenta: cuenta + 1, saldoVisto: `${saldo}.00` });
    for (const partes of [
      ...[[34, 32, 34], [32, 34, 34], [0, 0, 100], [100], [33, 0, 67]],
      ...[[20, 20, 20, 20, 20]],
    ])
      niega(await repartir(jefa, id, 1, [null, ...partes]), 409, PRIMERO_DESHACER);
    // Subirles sí: la diferencia queda por cobrar, nunca a favor.
    const r = await repartida(ana, id, 1, [null, 50, 50]);
    expect(saldos(r).reduce((a, b) => a + b, 0)).toBe(tres);
    await sinSobras(ana, id);
    expect((await debe(empresa))[0]).toBeGreaterThanOrEqual(una + dos);
  });

  it('anular un pago deja lo que falta, y pasarlo da exactamente el total', async () => {
    const { id } = await deEmpresa();
    const antes = (await debe(empresa))[0];
    const abono = pago({ monto: '100000.00' });
    sinFuga(await pagar(ana, id, abono), 200, 'abono');
    await pasada(ana, id, empresa, { saldoVisto: '140000.00' });
    sinFuga(await anular(jefa, id, 'pagos', abono.movimientoId), 200, 'anular el abono');
    await pasada(ana, id, empresa, { saldoVisto: '100000.00' });
    expect((await debe(empresa))[0] - antes).toBe(240_000);
    await sinSobras(ana, id);
  });
});

describe('órdenes que se prestan', () => {
  it('lo que el huésped pagó después y sobra se le devuelve, ni un peso más', async () => {
    const { id } = await deEmpresa();
    const antes = (await debe(empresa))[0];
    await pasada(ana, id, empresa);
    const agua = await consumido(ana, id);
    sinFuga(await pagar(ana, id, pago({ monto: '5000.00', saldoVisto: '5000.00' })), 200, 'agua');
    // Ya pagado: anularlo lo decide quien administra.
    sinFuga(await anular(jefa, id, 'consumos', agua), 200, 'no se la tomó');
    expect(await saldoDe(ana, id)).toBe('-5000.00');
    const visto = { aFavorVisto: '5000.00' };
    const demas = devolucion({ monto: '5001.00', ...visto });
    const r = await devolver(jefa, id, demas);
    expect([r.estado, r.json?.codigo]).toEqual([409, 'folio.devolucion_mayor_a_favor']);
    const suya = devolucion({ monto: '5000.00', ...visto });
    sinFuga(await devolver(await como('dueno'), id, suya), 200, 'devolver');
    expect(await saldoDe(ana, id)).toBe('0.00');
    expect((await debe(empresa))[0] - antes).toBe(240_000);
  });

  it('un consumo ya pasado no se anula aunque uno posterior del mismo valor lo tape (ADR-0033, punto 5)', async () => {
    const { id } = await deEmpresa();
    const agua = await consumido(ana, id);
    await pasada(ana, id, empresa, { saldoVisto: '245000.00' });
    // Personal del huésped: nunca se le pasó a la empresa.
    await consumido(ana, id);
    const r = await anular(ana, id, 'consumos', agua);
    expect(r.estado, 'la empresa paga ahora otra cosa que nadie le pasó').toBe(409);
  });

  it('anular una devolución no deja a la empresa debiendo más que la cuenta', async () => {
    const id = await h.reservada(ana, { companiaId: empresa });
    const antes = (await debe(empresa))[0];
    const abono = pago();
    sinFuga(await pagar(ana, id, abono), 200, 'pagar');
    sinFuga(await cancelar(ana, id, '48000.00'), 200, 'cancelar');
    const d = devolucion();
    sinFuga(await devolver(await como('dueno'), id, d), 200, 'devolver');
    sinFuga(await anular(jefa, id, 'pagos', abono.movimientoId), 200, 'anular el pago');
    // Cobra $ 48.000 y salieron $ 192.000 de la caja: faltan $ 240.000, que pasan a la empresa.
    await pasada(ana, id, empresa, { saldoVisto: '240000.00' });
    const r = await anular(jefa, id, 'pagos', d.movimientoId);
    const suma = (await debe(empresa))[0] - antes;
    expect([r.estado, suma], r.texto).toEqual([409, 240_000]);
    await sinSobras(jefa, id, 'cancelada por $ 48.000');
  });
});

it('la misma cuenta pasada, deshecha y vuelta a pasar suma una sola vez', async () => {
  const otra = await fiada('240000');
  // Pasar tiene tope por persona.
  const luis = (await conRoles('recepcion')).llamar;
  const { id } = await h.conLlegada(luis, { companiaId: otra });
  for (let i = 0; i < 4; i += 1) {
    const p = await pasada(luis, id, otra);
    niega(await pasar(luis, id, traslado(otra)), 409, 'folio.nada_por_pasar');
    sinFuga(await deshacerPase(jefa, id, p.trasladoId), 200, 'deshacer');
    // Un reintento de lo ya deshecho no lo revive ni dice que quedó.
    niega(await pasar(luis, id, p), 409, 'folio.ya_anulado');
    expect((await debe(otra))[0]).toBe(0);
    expect(await saldoDe(luis, id)).toBe('240000.00');
  }
  expect(await debe(otra)).toEqual([0, 8, 8]);
});

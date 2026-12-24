import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras, anular, quitarAdministradoras } from './apoyo-anular';
import { AUDITORIA, conHoy } from './apoyo-auditoria';
import {
  abrir,
  cerrada,
  cerrar,
  conCaja,
  conteo,
  explicada,
  guardada,
  listar,
  mia,
  niega,
  sinFuga,
  sinTocarCajas,
  uno,
} from './apoyo-caja';
import { limpiarFolios, desdeHoy, pagarSinAbrir as pagar, pago, ver } from './apoyo-folios';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Saber cuánto debería haber sin contar (#97, ADR-0030 punto 3): por las respuestas, por los errores y a punta de intentos. */
const FALTA = [
  { medio: 'efectivo', valor: '-73000.00' },
  { medio: 'nequi', valor: '-41000.00' },
];
/** Lo recibido y lo esperado en efectivo (con la base) y por Nequi. */
const DELATA = /73000|123000|41000|esperado|recibido/;
let personal: Empleado[];
let jefa: Empleado;
let tipoId: string;

usarIpsDesde(27392);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 6));
  personal = await recepcionistas(4);
  jefa = (await administradoras(1))[0]!;
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

/** Con $ 73.000 en efectivo y $ 41.000 por Nequi sobre una base de $ 50.000. */
async function cobrada({ llamar }: Empleado) {
  const id = await conCaja(llamar);
  const reserva = await desdeHoy(llamar, tipoId);
  const efectivo = pago({ monto: '73000.00' });
  sinFuga(await pagar(llamar, reserva, efectivo), 200, 'efectivo');
  const nequi = pago({ medio: 'nequi', monto: '41000.00', saldoVisto: '167000.00' });
  sinFuga(await pagar(llamar, reserva, nequi), 200, 'nequi');
  return { id, reserva, efectivo };
}

it('abierta, ninguna respuesta dice lo esperado: ni a su dueño ni a quien supervisa', async () => {
  const ana = personal[0]!;
  const { id, reserva } = await cobrada(ana);
  for (const llamar of [ana.llamar, jefa.llamar]) {
    const rs = [await mia(llamar), await listar(llamar, 'abiertas'), await uno(llamar, id)];
    for (const r of rs) {
      sinFuga(r, 200, 'abierta');
      expect(r.texto).not.toMatch(DELATA);
    }
    expect(rs[2]!.json).toMatchObject({ id, cierre: null });
  }
  expect((await abrir(ana.llamar, id)).texto).not.toMatch(DELATA);
  // Tampoco la cuenta de la reserva dice a qué caja fue cada pago.
  expect((await ver(ana.llamar, reserva)).texto).not.toContain(id);
  await sinTocarCajas(async () => {
    for (const [contado, diferencias] of [
      [conteo({ efectivo: '-1.00' }), []],
      [conteo(), [explicada('efectivo', '-73000.00', 'por-confirmar')]],
      [conteo(), [explicada('efectivo', '-1.00', 'por-confirmar')]],
    ] as const) {
      const r = await cerrar(ana.llamar, id, contado, diferencias);
      sinFuga(r, 400, JSON.stringify(diferencias));
      expect(r.texto).not.toMatch(/\d{4}/);
    }
  });
});

it('sondear con conteos queda en la actividad, intento por intento, y tiene tope por cuenta', async () => {
  const bea = personal[1]!;
  const { id } = await cobrada(bea);
  // Cada intento desde otra IP: el tope es de la cuenta.
  const intentar = (i: number) =>
    cerrar(
      conToken(bea.token, inject('entorno').hotelA.sedeId),
      id,
      conteo({ efectivo: `${50_000 + i}.00` }),
      i % 2 ? [] : [explicada('efectivo', '-1.00')],
    );
  for (let i = 0; i < 10; i += 1) {
    const r = await intentar(i);
    sinFuga(r, 200, `intento ${i}`);
    expect(cerrada(r)).toBe(false);
    expect(r.json?.diferencias).toEqual([
      { medio: 'efectivo', valor: `${i - 73_000}.00` },
      FALTA[1],
    ]);
  }
  const frenado = await intentar(10);
  niega(frenado, 429, 'solicitud.limite_cuenta');
  expect(frenado.texto).not.toMatch(DELATA);
  const g = await guardada(id);
  expect(g).toMatchObject({ cerradoPor: null, arqueo: [] });
  expect(g?.eventos).toEqual(['abierta', ...Array<string>(10).fill('descuadrada')]);
  // Nadie borra ese rastro cerrando después: el último conteo cuadra y los intentos siguen ahí.
  const bueno = conteo({ efectivo: '123000.00', nequi: '41000.00' });
  expect(cerrada(await cerrar(jefa.llamar, id, bueno))).toBe(true);
  expect((await guardada(id))?.eventos).toHaveLength(12);

  sinFuga(await bea.llamar('GET', conHoy()), 403, 'la actividad no es de recepción');
  const dueno = await como('dueno');
  const suyos = async () => {
    const r = await dueno('GET', conHoy(`miembroId=${bea.miembroId}`));
    expect(r.estado, r.texto).toBe(200);
    const todos = r.json?.movimientos as { tipo: string; detalle: { cambios: object[] } }[];
    return todos.filter((m) => m.tipo === 'folios.caja-descuadrada');
  };
  await expect.poll(suyos, { timeout: 20_000, interval: 1_000 }).toHaveLength(10);
  expect((await suyos())[0]!.detalle.cambios[0]).toMatchObject({
    ...{ campo: 'diferenciaCaja', de: 'efectivo' },
  });
  sinFuga(await jefa.llamar('GET', AUDITORIA), 403, 'quien supervisa tampoco la ve');
});

describe('con diferencias', () => {
  it('inventadas, parciales, de más o al revés: no cierran; las vistas con su motivo, sí', async () => {
    const eva = personal[2]!;
    const { id } = await cobrada(eva);
    const [efectivo, nequi] = [explicada('efectivo', '-73000.00'), explicada('nequi', '-41000.00')];
    const intentos = [
      ...[[efectivo], [nequi], [efectivo, explicada('tarjeta', '-41000.00')]],
      ...[
        [explicada('efectivo', '73000.00'), nequi],
        [explicada('efectivo', '-72999.00'), nequi],
      ],
      [efectivo, nequi, explicada('tarjeta', '1.00')],
    ];
    for (const diferencias of intentos) {
      const r = await cerrar(eva.llamar, id, conteo(), diferencias);
      sinFuga(r, 200, JSON.stringify(diferencias));
      expect([cerrada(r), r.json?.diferencias]).toEqual([false, FALTA]);
    }
    expect((await guardada(id))?.arqueo).toEqual([]);
    expect(cerrada(await cerrar(eva.llamar, id, conteo(), [nequi, efectivo]))).toBe(true);
    const g = await guardada(id);
    expect(g?.arqueo[0]).toBe('efectivo 123000.00 50000.00 sin-explicacion');
    expect(g?.eventos).toHaveLength(intentos.length + 2);
    // Ya cerrada no se corrige: ni otro conteo ni otro motivo, tampoco por quien supervisa.
    await sinTocarCajas(async () => {
      const otroMotivo = [explicada('efectivo', '-73000.00', 'gasto-o-retiro'), nequi];
      for (const llamar of [eva.llamar, jefa.llamar]) {
        niega(await cerrar(llamar, id, conteo(), otroMotivo), 409, 'caja.ya_cerrada');
        niega(await cerrar(llamar, id, conteo({ nequi: '1.00' })), 409, 'caja.ya_cerrada');
      }
      expect(cerrada(await cerrar(eva.llamar, id, conteo(), [efectivo, nequi]))).toBe(true);
    });
  });

  it('un motivo de más no cierra una descuadrada ni queda escrito en la que cuadra', async () => {
    const luz = personal[3]!;
    const { id, reserva, efectivo } = await cobrada(luz);
    sinFuga(await anular(jefa.llamar, reserva, 'pagos', efectivo.movimientoId), 200, 'anular');
    // Vio que faltaban $ 73.000 y ese pago se anuló mientras contaba: ahora cuadra sin motivo.
    const bueno = conteo({ nequi: '41000.00' });
    const r = await cerrar(luz.llamar, id, bueno, [explicada('efectivo', '-73000.00')]);
    expect(cerrada(r)).toBe(true);
    expect((await guardada(id))?.arqueo).toEqual([
      ...['efectivo 50000.00 50000.00', 'nequi 41000.00 41000.00'],
      ...['tarjeta 0.00 0.00', 'transferencia 0.00 0.00'],
    ]);
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  conActivacion,
  entregar,
  estadoDe,
  hechosReales,
  inventado,
  movimientosDe,
  ordenReal,
  vigenciaDe,
} from './apoyo-activar-plan';
import { avisar } from './apoyo-avisos-wompi';
import { sembrarCortesia } from './apoyo-cortesias';
import { consultar } from './apoyo-habitaciones';
import { type Hotel, hotelDe, sedeExtra } from './apoyo-hotel-nuevo';
import { nombrar, quitarOperadores } from './apoyo-oferta';
import {
  duenaNueva,
  hechosDe,
  pagoDeHace,
  publicarVenta,
  transaccion,
  type Venta,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Devolver el pago (#82) apaga lo que esa orden encendió, y nada más: ni regalos, ni pruebas, ni otra orden. */
let venta: Venta;
let hotel: Hotel;
let operadora: string;

usarIpsDesde(130);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
  operadora = await nombrar(inject('entorno').hotelB.administrador);
});
beforeEach(async () => {
  hotel = hotelDe(await duenaNueva());
});
afterAll(quitarOperadores);

/** Una orden real ya cobrada y activada, que Wompi dará por devuelta la próxima vez. */
async function activada(opciones: Parameters<typeof ordenReal>[2] = {}) {
  const o = await ordenReal(hotel, venta, opciones);
  const id = transaccion('APPROVED-VOIDED', o.referencia);
  await avisar(id);
  await entregar(...(await hechosReales(o.ordenId)));
  return { ...o, devolver: () => avisar(id) };
}
const ultimo = async (ordenId: string) => (await hechosReales(ordenId)).at(-1)!;

describe('qué se apaga', () => {
  it('los módulos de esa orden en todas sus sedes, una sola vez aunque el aviso se repita', async () => {
    const playa = await sedeExtra(hotel.empresaId);
    const modulos = ['servicios', 'lavanderia'];
    const o = await activada({ modulos, sedes: [hotel.sedeId, playa] });
    for (const sede of [hotel.sedeId, playa])
      for (const m of modulos) expect(await estadoDe(sede, m)).toBe('activo');
    await Promise.all([o.devolver(), o.devolver(), o.devolver()]);
    expect(await hechosDe(o.ordenId)).toEqual(['cobros.orden-pagada', 'cobros.orden-anulada']);
    const anulada = await ultimo(o.ordenId);
    await Promise.all([1, 2, 3, 4].map(() => entregar(anulada)));
    for (const sede of [hotel.sedeId, playa]) {
      for (const m of modulos) expect(await estadoDe(sede, m)).toBe('solo-lectura');
      expect((await movimientosDe(sede)).filter((m) => m.tipo === 'revocar')).toHaveLength(2);
    }
  });

  it('no el regalo ni la prueba que dio la consola, antes o después del pago (#74)', async () => {
    await sembrarCortesia(hotel, operadora, 10);
    const o = await activada({ modulos: ['servicios', 'lavanderia'] });
    await sembrarCortesia(hotel, operadora, 10, { modulo: 'lavanderia', origen: 'prueba' });
    await o.devolver();
    await entregar(await ultimo(o.ordenId));
    const cortes = (await movimientosDe(hotel.sedeId)).filter((m) => m.tipo === 'revocar');
    expect(cortes.map((m) => m.origen)).toEqual(['suscripcion', 'suscripcion']);
    for (const m of ['servicios', 'lavanderia'])
      expect(await estadoDe(hotel.sedeId, m)).toBe('activo');
  });

  it('no lo de un regalo a otro hotel ni lo de otro hotel con la misma orden', async () => {
    const o = await activada();
    const otro = hotelDe(await duenaNueva());
    await sembrarCortesia(otro, operadora, 10);
    await o.devolver();
    const ajeno = inventado(otro, { ordenId: o.ordenId }, 'cobros.orden-anulada');
    await expect(entregar(ajeno)).rejects.toThrow(/No existe la orden/);
    expect(await estadoDe(otro.sedeId)).toBe('activo');
    expect(await estadoDe(hotel.sedeId), 'el evento de otra empresa no apaga').toBe('activo');
  });
});

describe('con otro pago de la misma orden', () => {
  it('cobrada dos veces, devolver uno la deja encendida y devolver los dos la apaga', async () => {
    const o = await activada();
    const segundo = await pagoDeHace(hotel.empresaId, o.ordenId, 0, 'real');
    const id = transaccion('APPROVED-VOIDED', segundo);
    await avisar(id);
    await o.devolver();
    expect(await vigenciaDe(o.ordenId)).toMatchObject({ estado: 'pagada' });
    await avisar(id);
    await entregar(await ultimo(o.ordenId));
    expect(await vigenciaDe(o.ordenId)).toMatchObject({ estado: 'anulada' });
    expect(await estadoDe(hotel.sedeId)).toBe('solo-lectura');
  });

  // ADR-0021 §8: lo de prueba no movió dinero. Devuelto el pago real, nada cubre el plan.
  it('devolver el pago real la apaga, aunque quede uno de prueba aprobado', async () => {
    const o = await activada();
    const dePrueba = await pagoDeHace(hotel.empresaId, o.ordenId, 0);
    await avisar(transaccion('APPROVED', dePrueba));
    await o.devolver();
    await entregar(...(await hechosReales(o.ordenId)));
    expect(await vigenciaDe(o.ordenId)).toMatchObject({ estado: 'anulada' });
    expect(await estadoDe(hotel.sedeId)).toBe('solo-lectura');
  });
});

describe('con otra orden del mismo hotel', () => {
  it('devolver el mes pasado no apaga el que está pagado', async () => {
    const vieja = await ordenReal(hotel, venta);
    const id = transaccion('VOIDED', vieja.referencia);
    await consultar(
      `UPDATE pagos_plan SET estado = 'aprobado', transaccion_id = $2 WHERE referencia = $1`,
      [vieja.referencia, id],
    );
    await consultar(
      `UPDATE ordenes_plan SET estado = 'pagada', vigente_desde = current_date - 40, vigente_hasta = current_date - 10
        WHERE id = $1`,
      [vieja.ordenId],
    );
    await entregar(inventado(hotel, { ordenId: vieja.ordenId }));
    expect(await estadoDe(hotel.sedeId)).toBe('solo-lectura');
    await activada();
    expect(await estadoDe(hotel.sedeId)).toBe('activo');
    await avisar(id);
    expect(await vigenciaDe(vieja.ordenId)).toMatchObject({ estado: 'anulada' });
    await entregar(await ultimo(vieja.ordenId));
    expect(await estadoDe(hotel.sedeId)).toBe('activo');
  });

  it('devuelta y vuelta a pagar el mismo día: los avisos viejos en cualquier orden no estorban', async () => {
    const a = await activada({ modulos: ['servicios', 'lavanderia'] });
    await a.devolver();
    const [pagada, anulada] = await hechosReales(a.ordenId);
    // La nueva se activa antes de que la cola cuente la devolución de la primera.
    const b = await activada({ modulos: ['servicios'] });
    await entregar(anulada!, pagada!, anulada!);
    expect(await estadoDe(hotel.sedeId)).toBe('activo');
    expect(await estadoDe(hotel.sedeId, 'lavanderia'), 'solo la tenía la devuelta').toBe(
      'solo-lectura',
    );
    await b.devolver();
    await entregar(await ultimo(b.ordenId), pagada!);
    expect(await estadoDe(hotel.sedeId)).toBe('solo-lectura');
  });
});

describe('fuera de orden', () => {
  it('la devolución antes que el pago, y el pago repetido después: queda apagado', async () => {
    const o = await ordenReal(hotel, venta);
    const id = transaccion('APPROVED-VOIDED', o.referencia);
    await avisar(id);
    await avisar(id);
    const [pagada, anulada] = await hechosReales(o.ordenId);
    await entregar(anulada!, pagada!, anulada!, pagada!);
    expect(await estadoDe(hotel.sedeId)).not.toBe('activo');
    expect((await movimientosDe(hotel.sedeId)).filter((m) => m.tipo === 'otorgar')).toEqual([]);
  });

  it('devolver mientras se enciende termina apagado, vuelta tras vuelta', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const o = await ordenReal(hotel, venta);
      const id = transaccion('APPROVED-VOIDED', o.referencia);
      await avisar(id);
      const pagada = await ultimo(o.ordenId);
      await conActivacion(async (m) => {
        const encender = [m.manejar(pagada), m.manejar(pagada)];
        await avisar(id);
        await Promise.all([...encender, m.manejar(await ultimo(o.ordenId)), m.manejar(pagada)]);
      });
      expect(await vigenciaDe(o.ordenId)).toMatchObject({ estado: 'anulada' });
      expect(await estadoDe(hotel.sedeId), `vuelta ${vuelta}`).not.toBe('activo');
    }
  });
});

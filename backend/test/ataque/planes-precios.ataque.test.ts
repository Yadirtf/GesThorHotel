import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buscar, dia } from './apoyo-disponibilidad';
import { consultar, tipo, TIPOS } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conPlan, gerentes, porTurnos, sinFuga, vaciarPlanes } from './apoyo-planes';
import {
  choque,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
} from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { precios, TARIFAS } from './apoyo-tarifas';
import { fila } from './apoyo-tarifas-personas';
import type { Respuesta } from './cliente';
import { usarIpsDesde } from './cliente';

/** Cuánto se cobra con un plan (#79, ADR-0017 puntos 18 a 20). */
let alguien: () => Llamar;
let vende: () => Llamar;
let tipoId: string;

usarIpsDesde(118);
beforeAll(async () => {
  await restaurarHoteles();
  alguien = porTurnos(await gerentes(4));
  vende = porTurnos(await recepcionistas(8));
  ({ tipoId } = await enVenta(alguien(), 20));
});
beforeEach(vaciarPlanes);
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const cotizado = async (planId: string, de: string, [desde, hasta] = [10, 12], personas = 2) => {
  const ruta = buscar(dia(desde), dia(hasta)).replace('personas=1', `personas=${personas}`);
  const r = await vende()('GET', ruta);
  sinFuga(r, 200, 'cotizar');
  const tipos = r.json!.tipos as { tipoId: string; planes: { planId: string; total: string }[] }[];
  return tipos.find((t) => t.tipoId === de)?.planes.find((p) => p.planId === planId)?.total;
};
const cancelacion = (id: string) => `${RESERVAS}/${id}/cancelacion`;
const costo = (id: string) => vende()('GET', cancelacion(id));
const cancelar = (id: string, motivo: string, penalidadVista: string) =>
  vende()('POST', cancelacion(id), { motivo, penalidadVista });
const penalidad = (r: Respuesta, motivo = 'huesped') =>
  (r.json!.opciones as { motivo: string; penalidad: string }[]).find((o) => o.motivo === motivo)
    ?.penalidad;
/** Vende con el plan al total cotizado y devuelve la reserva. */
async function vendida(planId: string, desde: number, hasta = desde + 2, personas = 2) {
  const totalVisto = await cotizado(planId, tipoId, [desde, hasta], personas);
  const p = pedido(tipoId, {
    planId,
    totalVisto,
    personas,
    entrada: dia(desde),
    salida: dia(hasta),
  });
  sinFuga(await reservar(vende(), p), 201, 'vender con plan');
  return p;
}

describe('el total', () => {
  it('de otro plan, de la tarifa normal o casi: no vende', async () => {
    const barato = await conPlan(alguien(), { suplemento: null, descuento: 50 });
    const caro = await conPlan(alguien(), { descuento: null, suplemento: '1000000' });
    await sinVender(async () => {
      for (const [planId, totalVisto] of [
        [null, '120000.00'],
        [undefined, '120000.00'],
        [barato.planId, '240000.00'],
        [barato.planId, '4240000.00'],
        [caro.planId, '240000.00'],
        [caro.planId, '120000.00'],
        [caro.planId, '4239999.99'],
        [barato.planId, '0120000.00'],
      ])
        choque(
          await reservar(vende(), pedido(tipoId, { planId, totalVisto })),
          'reserva.precio_cambio',
          `${planId} ${totalVisto}`,
        );
    });
    expect((await vendida(barato.planId, 20)).totalVisto).toBe('120000.00');
    expect((await vendida(caro.planId, 20)).totalVisto).toBe('4240000.00');
  });

  it('noches con centavos en el descuento: lo cotizado, lo vendido y lo guardado coinciden', async () => {
    const p = await conPlan(alguien(), { suplemento: null, descuento: 33 });
    for (const [i, noche] of ['1000', '1001', '1493', '3333', '99999', '12345679'].entries()) {
      const r = await alguien()('PATCH', TARIFAS, { precios: precios(tipoId, noche) });
      sinFuga(r, 200, noche);
      const { reservaId, totalVisto } = await vendida(p.planId, 30 + 5 * i, 33 + 5 * i);
      // En pesos enteros, sin flotantes, y nunca por debajo de $ 1.000.
      const esperado =
        3n *
        [BigInt(noche) - (BigInt(noche) * 33n + 50n) / 100n, 1000n].reduce((a, b) =>
          a > b ? a : b,
        );
      expect(totalVisto, noche).toBe(`${esperado}.00`);
      const [suma] = await consultar<{ total: string }>(
        'SELECT sum(precio)::text AS total FROM noches_reserva WHERE reserva_id = $1',
        [reservaId],
      );
      expect(suma!.total).toBe(totalVisto);
    }
    await alguien()('PATCH', TARIFAS, { precios: precios(tipoId, '120000') });
  });

  it('lo más caro posible: 366 noches para 20 con suplemento se vende y se cancela', async () => {
    const grande = tipo({ capacidad: 20, camas: { doble: 10 } });
    sinFuga(await alguien()('POST', TIPOS, grande), 201, 'tipo de 20');
    const caro = '100000000';
    const segun = { una: null, adicional: { incluidas: 1, precio: caro } };
    const tarifa = { precios: [fila(grande.tipoId, caro, segun)] };
    sinFuga(await alguien()('PATCH', TARIFAS, tarifa), 200, 'tarifa');
    await consultar(
      `INSERT INTO habitaciones (empresa_id, sede_id, id, numero, tipo_id)
       SELECT empresa_id, sede_id, gen_random_uuid(), 'G1', id FROM tipos_habitacion WHERE id = $1`,
      [grande.tipoId],
    );
    const plan = { suplemento: '1000000', descuento: null, noReembolsable: true };
    const p = await conPlan(alguien(), plan);
    const totalVisto = await cotizado(p.planId, grande.tipoId, [1, 367], 20);
    expect(totalVisto).toBe('739320000000.00');
    const venta = pedido(grande.tipoId, {
      ...{ planId: p.planId, totalVisto, personas: 20, entrada: dia(1), salida: dia(367) },
    });
    sinFuga(await reservar(vende(), venta), 201, 'la más cara');
    const r = await costo(venta.reservaId);
    expect(penalidad(r)).toBe('147864000000.00');
    sinFuga(await cancelar(venta.reservaId, 'huesped', '147864000000.00'), 200, 'cancelar');
  });
});

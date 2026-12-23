import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { finDeRetracto, leerFecha } from '@gesthor/dominio';
import { buscar, dia } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  archivado,
  conPlan,
  gerentes,
  porTurnos,
  rutaDe,
  sinFuga,
  vaciarPlanes,
} from './apoyo-planes';
import {
  choque,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
} from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import type { Respuesta } from './cliente';
import { usarIpsDesde } from './cliente';

/** Cuánto cuesta cancelar lo vendido con un plan (#79, ADR-0017 puntos 21 y 22). */
const { empresaId } = inject('entorno').hotelA;
let alguien: () => Llamar;
let vende: () => Llamar;
let tipoId: string;

usarIpsDesde(148);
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

describe('cancelar uno no reembolsable', () => {
  const NO = { suplemento: null, descuento: 10, noReembolsable: true };
  const vendidaEn = (id: string, desde: number) =>
    consultar('UPDATE reservas SET no_reembolsable_desde = $2 WHERE id = $1', [id, dia(desde)]);

  it('a menos de cinco días: cuesta el 20 % desde que se reserva, salvo por el hotel', async () => {
    const p = await conPlan(alguien(), NO);
    const { reservaId } = await vendida(p.planId, 4);
    const r = await costo(reservaId);
    expect(r.json).toMatchObject({ gratisHasta: null, nuncaGratis: true });
    expect([penalidad(r), penalidad(r, 'hotel')]).toEqual(['43200.00', '0.00']);
    for (const visto of ['0.00', '43199.99', '216000.00'])
      choque(await cancelar(reservaId, 'huesped', visto), 'reserva.penalidad_cambio', visto);
    // Archivar o ajustar el plan después no lo vuelve gratis ni cambia lo que cuesta.
    sinFuga(await alguien()('PATCH', rutaDe(p.planId), { descuento: 50 }), 200, 'ajustar');
    sinFuga(await alguien()('POST', archivado(p.planId)), 204, 'archivar');
    expect(penalidad(await costo(reservaId))).toBe('43200.00');
    const hecha = await cancelar(reservaId, 'huesped', '43200.00');
    sinFuga(hecha, 200, 'cancelar');
    expect(hecha.json?.plan).toEqual({ nombre: p.nombre, noReembolsable: true });
  });

  const finSiSeVendio = (cuando: number) =>
    finDeRetracto(leerFecha(dia(cuando))!, leerFecha(dia(40))!)!;

  it('el retracto: gratis hasta el quinto día hábil y desde el siguiente cuesta', async () => {
    const p = await conPlan(alguien(), NO);
    const { reservaId } = await vendida(p.planId, 40);
    const leido = await costo(reservaId);
    const fin = finSiSeVendio(0);
    expect(leido.json).toMatchObject({
      ...{ gratisHasta: { fecha: fin, hora: '23:59' }, nuncaGratis: false },
    });
    expect(penalidad(leido)).toBe('0.00');
    choque(await cancelar(reservaId, 'huesped', '43200.00'), 'reserva.penalidad_cambio');
    // Corre la venta hacia atrás hasta que el plazo acaba hoy, y luego hasta que acabó ayer o antes.
    let hoy = 0;
    while (finSiSeVendio(hoy) > dia(0)) hoy -= 1;
    const acabaHoy = finSiSeVendio(hoy) === dia(0);
    await vendidaEn(reservaId, hoy);
    expect(penalidad(await costo(reservaId))).toBe(acabaHoy ? '0.00' : '43200.00');
    await vendidaEn(reservaId, -30);
    expect(penalidad(await costo(reservaId))).toBe('43200.00');
    choque(await cancelar(reservaId, 'huesped', '0.00'), 'reserva.penalidad_cambio');
    await vendidaEn(reservaId, 0);
    sinFuga(await cancelar(reservaId, 'huesped', '0.00'), 200, 'arrepentirse');
    const [hecho] = await consultar<{ carga: Record<string, unknown> }>(
      `SELECT carga FROM plataforma.outbox WHERE empresa_id = $1
         AND tipo = 'reservas.reserva-cancelada' AND carga->>'reservaId' = $2`,
      [empresaId, reservaId],
    );
    expect(hecho!.carga.plazoGratis).toEqual({ fecha: fin, hora: '23:59' });
  });
});

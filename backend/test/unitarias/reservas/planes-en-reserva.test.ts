import { describe, expect, it } from 'vitest';
import type { PedidoDeReserva } from '../../../src/modulos/reservas/aplicacion/crear-reserva';
import { plan } from '../tarifas/tarifas-en-memoria';
import { quien, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Vender con un plan (#79): $ 20.000 más por persona y noche, o 10 % menos no reembolsable. */
const DESAYUNO = plan(501, { nombre: 'Con desayuno' });
const FIJO = plan(502, {
  nombre: 'No reembolsable',
  suplemento: null,
  descuento: 10,
  noReembolsable: true,
});
const pedido = (cambios: Partial<PedidoDeReserva> = {}): PedidoDeReserva => ({
  reservaId: uuid(701),
  tipoId: uuid(1),
  entrada: '2027-01-10',
  salida: '2027-01-12',
  personas: 2,
  huespedId: null,
  planId: DESAYUNO.planId,
  companiaId: null,
  habitacionId: null,
  totalVisto: '440000.00',
  ...cambios,
});
const armar = () => {
  const sede = sedeEnMemoria();
  sede.tarifas.planes.push(FIJO, DESAYUNO);
  const codigo = async (p: PedidoDeReserva) => {
    const r = await sede.crear.ejecutar(quien, p);
    return r.ok ? r.valor.total.aTexto() : r.error.codigo;
  };
  return { sede, codigo };
};

describe('vender con un plan', () => {
  it('cotiza el total de cada plan en los tipos que se pueden ofrecer', async () => {
    const { sede } = armar();
    const fechas = { entrada: '2027-01-10', salida: '2027-01-12' };
    const r = await sede.cotizar.ejecutar(quien, { fechas, personas: 2, companiaId: null });
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor.planes.map((p) => p.nombre)).toEqual(['Con desayuno', 'No reembolsable']);
    const totales = r.valor.tipos.map((t) => [
      t.total?.aTexto() ?? null,
      ...t.planes.map((p) => p.total.aTexto()),
    ]);
    expect(totales).toEqual([
      ['360000.00', '440000.00', '324000.00'],
      ['800000.00', '880000.00', '720000.00'],
      [null],
    ]);
  });

  it('cobra lo cotizado, noche por noche, y la reserva dice su plan', async () => {
    const { sede, codigo } = armar();
    expect(await codigo(pedido({ totalVisto: '360000.00' }))).toBe('reserva.precio_cambio');
    expect(await codigo(pedido())).toBe('440000.00');
    const [vista] = (await sede.ultimas.ejecutar(quien, null)).reservas;
    expect(vista?.plan).toEqual({
      nombre: 'Con desayuno',
      noReembolsable: false,
      convenio: false,
    });
    expect(vista).not.toHaveProperty('planId');
    expect(sede.condiciones.noReembolsableDesde).toBeNull();
    expect(sede.eventos[0]?.carga).toMatchObject({ planId: DESAYUNO.planId });
  });

  it('uno no reembolsable guarda el día en que se vendió', async () => {
    const { sede, codigo } = armar();
    expect(await codigo(pedido({ planId: FIJO.planId, totalVisto: '324000.00' }))).toBe(
      '324000.00',
    );
    expect(sede.condiciones.noReembolsableDesde).toBe('2026-12-22');
  });

  it('archivado mientras hablaban: no se vende, y no dice que cambió el precio', async () => {
    const { sede, codigo } = armar();
    sede.tarifas.planes.pop();
    expect(await codigo(pedido())).toBe('reserva.plan_no_disponible');
    expect(sede.reservas).toEqual([]);
  });

  it('un reintento recibe la suya aunque ya no exista el plan; con otro plan es otro pedido', async () => {
    const { sede, codigo } = armar();
    expect(await codigo(pedido())).toBe('440000.00');
    sede.tarifas.planes.length = 0;
    expect(await codigo(pedido())).toBe('440000.00');
    expect(await codigo(pedido({ planId: null }))).toBe('reserva.id_en_uso');
    expect(sede.reservas).toHaveLength(1);
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { hotelDe, sociaDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  confirmarCon,
  crear,
  cuantasOrdenes,
  duenaNueva,
  fila,
  FUGA_COBROS,
  ordenConPago,
  pagar,
  pedido,
  publicarVenta,
  rechaza,
  TOTAL,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { llenarHasta } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Entradas hostiles del dueño (#75): el precio lo pone el servidor, y nada raro da 500 ni queda guardado. */
let vieja: Venta;
let venta: Venta;
let duenas: string[];
let marca: number;
let turno = 0;
/** Entre varias dueñas del mismo hotel: cada una crea hasta 30 órdenes por hora. */
const token = (): string => duenas[(turno += 1) % duenas.length]!;

usarIpsDesde(60);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  vieja = await publicarVenta();
  venta = await publicarVenta();
  duenas = [await duenaNueva()];
  while (duenas.length < 4) duenas.push(await sociaDe(duenas[0]!));
});
afterAll(async () => {
  await quitarOperadores();
});

async function malos(casos: readonly (readonly [string, unknown])[]): Promise<void> {
  const antes = await cuantasOrdenes();
  for (const [muestra, cuerpo] of casos) rechaza(await crear(token(), cuerpo), 400, muestra);
  expect(await cuantasOrdenes()).toBe(antes);
}
const conSedes = (sedes: unknown) => pedido(duenas[0]!, venta, { sedes });
const sede = (habitaciones: unknown, modulos?: unknown) => fila(duenas[0]!, habitaciones, modulos);

describe('lo que decide el servidor', () => {
  it('precio, total, estado, empresa o pago en el cuerpo: 400', async () => {
    const campos = {
      precio: '1',
      total: '1.00',
      subtotal: 1,
      iva: '0.00',
      estado: 'pagada',
      empresaId: hotelDe(duenas[0]!).empresaId,
      catalogoVersion: '2020-01-01',
      pago: { estado: 'aprobado' },
    };
    await malos(Object.entries(campos).map(([k, v]) => [k, pedido(duenas[0]!, venta, { [k]: v })]));
    await malos([
      ['precio en la sede', conSedes([{ ...sede(20), precio: '1' }])],
      ['__proto__', JSON.parse(`{"__proto__":{"total":"1"}}`) as object],
    ]);
  });

  it('un monto al abrir el pago o al confirmar no cambia lo que se cobra', async () => {
    const t = await duenaNueva();
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const r = await pagar(t, ordenId, { total: '1.00', 'amount-in-cents': 1, referencia: 'x' });
    expect([200, 400]).toContain(r.estado);
    if (r.estado === 200) expect(r.texto).toContain('amount-in-cents=14280000&');
    const cuerpo = { transaccionId: transaccion('DECLINED', referencia), estado: 'APPROVED' };
    rechaza(await confirmarCon(t, ordenId, cuerpo), 400, 'estado al confirmar');
    expect((await ver(t, ordenId)).json).toMatchObject({ total: TOTAL, estado: 'pendiente' });
  });
});

describe('qué se contrata', () => {
  it('oferta vieja, futura o el borrador, y el plan de la oferta vieja', async () => {
    const antes = await cuantasOrdenes();
    const sola = pedido(duenas[0]!, vieja);
    for (const cuerpo of [
      sola,
      { ...sola, oferta: venta.oferta + 1 },
      { ...pedido(duenas[0]!, venta), oferta: vieja.oferta },
      { ...pedido(duenas[0]!, venta), oferta: 2_147_483_647 },
    ])
      rechaza(await crear(token(), cuerpo), 409, `oferta ${cuerpo.oferta}`, 'orden.oferta_cambio');
    expect(await cuantasOrdenes()).toBe(antes);
    await malos([
      ['borrador', pedido(duenas[0]!, venta, { oferta: 0 })],
      ['oferta grande', pedido(duenas[0]!, venta, { oferta: 2_147_483_648 })],
      ['oferta texto', pedido(duenas[0]!, venta, { oferta: String(venta.oferta) })],
      ['plan viejo con oferta nueva', pedido(duenas[0]!, venta, { planId: vieja.planId })],
      ['plan inventado', pedido(duenas[0]!, venta, { planId: randomUUID() })],
      ['plan que todavía no se vende', pedido(duenas[0]!, venta, { planId: venta.planEnCamino })],
    ]);
  });

  it('módulos no disponibles, repetidos, del prototipo o que no son una lista', async () => {
    const listas: unknown[] = [
      ['motor-reservas'],
      ['motor-reservas', 'motor-reservas'],
      ['nucleo'],
      ['__proto__'],
      ['constructor'],
      ["x'); DROP TABLE ordenes_plan; --"],
      ['\u0000'],
      [null],
      Array(61).fill('spa'),
      'spa',
      {},
      null,
    ];
    await malos(listas.map((m) => [JSON.stringify(m).slice(0, 40), conSedes([sede(20, m)])]));
  });

  it('habitaciones negativas, cero, con decimales, enormes o de otro tipo; sin sedes o demasiadas', async () => {
    const numeros: unknown[] = [-1, 0, 5001, 1e308, 20.5, '20', null, [20]];
    await malos(numeros.map((n) => [`habitaciones ${String(n)}`, conSedes([sede(n)])]));
    await malos([
      ['una buena y una negativa', conSedes([sede(5000), sede(-4999)])],
      ['sin sedes', conSedes([])],
      ['201 sedes', conSedes(Array(201).fill(sede(1)))],
      ['sedes objeto', conSedes({ 0: sede(20), length: 1 })],
    ]);
  });

  it('200 sedes de 5.000 habitaciones: el total es exacto en la orden y en el enlace', async () => {
    const t = await duenaNueva();
    const { empresaId } = hotelDe(t);
    await llenarHasta(empresaId, 200);
    const sedes = await consultar<{ id: string }>('SELECT id FROM sedes WHERE empresa_id = $1', [
      empresaId,
    ]);
    const cuerpo = conSedes(sedes.map(({ id }) => ({ ...sede(5000), sedeId: id })));
    const r = await crear(t, cuerpo);
    expect(r.json, r.texto.slice(0, 300)).toMatchObject({
      subtotal: '6000000000.00',
      iva: '1140000000.00',
      total: '7140000000.00',
    });
    expect((await pagar(t, cuerpo.ordenId)).texto).toContain('amount-in-cents=714000000000&');
  });
});

it('nada de esto dejó llaves, SQL ni tablas en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_COBROS);
});

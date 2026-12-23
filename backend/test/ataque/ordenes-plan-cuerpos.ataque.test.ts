import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registroDesde } from './apoyo-habitaciones';
import { quitarOperadores } from './apoyo-oferta';
import {
  confirmar,
  crear,
  degradar,
  duenaNueva,
  FUGA_COBROS,
  fotoOrden,
  ORDENES,
  ordenConPago,
  pagar,
  pedido,
  publicarVenta,
  rechaza,
  suSede,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Ids, cuerpos y transacciones malformados (#75): ni un 500, ni una petición a otra dirección de Wompi. */
let venta: Venta;
let ana: string;
let marca: number;

usarIpsDesde(95);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  venta = await publicarVenta();
  ana = await duenaNueva();
});
afterAll(async () => {
  await quitarOperadores();
  await degradar();
});

describe('ids y cuerpos', () => {
  it('ids de orden raros en la ruta o en el cuerpo, JSON roto y cuerpos enormes', async () => {
    for (const cuerpo of [
      pedido(venta, { ordenId: `${randomUUID()}'--` }),
      pedido(venta, { ordenId: [randomUUID()] }),
      [pedido(venta)],
      null,
    ])
      rechaza(await crear(ana, cuerpo), 400, JSON.stringify(cuerpo));
    for (const id of ['0', "'%20OR%201=1--", `${randomUUID()}%00`, '%2e%2e%2foferta', '__proto__'])
      for (const r of [await ver(ana, id), await pagar(ana, id)])
        expect([400, 404], `${id}: ${r.texto}`).toContain(r.estado);
    const cabeceras = { Authorization: `Bearer ${ana}`, ...suSede(ana) };
    for (const [crudo, estado] of [
      ['{"ordenId":', 400],
      [`{"ordenId":"${'x'.repeat(2_000_000)}"}`, 413],
    ] as const)
      rechaza(
        await pedir('POST', ORDENES, { crudo, cabeceras, desde: ipNueva() }),
        estado,
        crudo.slice(0, 20),
      );
  });

  it('un id de transacción que intenta salirse de la ruta de Wompi: 400 y la orden sigue igual', async () => {
    const t = ana;
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const antes = await fotoOrden(ordenId);
    const buena = transaccion('APPROVED', referencia);
    for (const id of [
      `../${buena}`,
      `x/../${buena}`,
      `..%2f${buena}`,
      `${buena}?a=1`,
      `${buena}#`,
      `${buena}\n`,
      `${buena}\r\nHost: x`,
      ` ${buena}`,
      `https://127.0.0.1/${buena}`,
      '@evil.test',
      `${buena}\u0000`,
      'ａ',
      'a'.repeat(65),
      '',
      '.',
      7,
      null,
      [buena],
      { id: buena },
    ])
      rechaza(await confirmar(t, ordenId, id), 400, JSON.stringify(id));
    expect(await fotoOrden(ordenId)).toEqual(antes);
  });
});

it('nada de esto dejó llaves, SQL ni tablas en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_COBROS);
});

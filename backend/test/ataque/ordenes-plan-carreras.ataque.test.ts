import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { consultar, estados } from './apoyo-habitaciones';
import { sociaDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  confirmar,
  crear,
  cuantasOrdenes,
  duenaNueva,
  enlaceDe,
  fila,
  fotoOrden,
  hechosDe,
  orden,
  ordenConPago,
  pagar,
  pedido,
  publicarVenta,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Doble clic, dos pestañas y dos dueñas a la vez (#75): una orden, un pago vivo y un solo cobro. Y los topes. */
let venta: Venta;
let ana: string;
let eva: string;

usarIpsDesde(180);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
});
beforeEach(async () => {
  ana = await duenaNueva();
  eva = await sociaDe(ana);
});
afterAll(async () => {
  await quitarOperadores();
});
const aLaVez = <T>(n: number, hacer: (token: string, i: number) => Promise<T>): Promise<T[]> =>
  Promise.all(Array.from({ length: n }, (_, i) => hacer(i % 2 ? ana : eva, i)));
const pagosDe = (ordenId: string) =>
  consultar<{ estado: string }>('SELECT estado FROM pagos_plan WHERE orden_id = $1', [ordenId]);

describe('en paralelo', () => {
  it('la misma orden 10 veces: una sola, con sus sedes una vez, y repetirla después da la misma', async () => {
    const p = pedido(ana, venta);
    const antes = await cuantasOrdenes();
    const rs = await aLaVez(10, (t) => crear(t, p));
    expect(estados(rs)).toEqual({ 200: 10 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect(await cuantasOrdenes()).toBe(antes + 1);
    const foto = await fotoOrden(p.ordenId);
    expect((await crear(ana, p)).texto).toBe(rs[0]!.texto);
    expect(await fotoOrden(p.ordenId)).toEqual(foto);
  });

  it('el mismo id con 8 planes distintos: gana uno, entero, y los demás dan 409', async () => {
    const base = pedido(ana, venta);
    const rs = await aLaVez(8, (t, i) => crear(t, { ...base, sedes: [fila(ana, 20 + i)] }));
    expect(estados(rs)).toEqual({ 200: 1, 409: 7 });
    expect(rs.filter((r) => r.estado === 409).map((r) => r.json?.codigo)).toEqual(
      Array(7).fill('orden.id_en_uso'),
    );
    const gana = rs.find((r) => r.estado === 200)!;
    expect((await ver(ana, base.ordenId)).json).toEqual(gana.json);
  });

  it('abrir el pago 12 veces: la misma referencia y la misma firma', async () => {
    const ordenId = await orden(ana, venta);
    const rs = await aLaVez(12, (t) => pagar(t, ordenId));
    expect(estados(rs)).toEqual({ 200: 12 });
    expect(new Set(rs.map((r) => enlaceDe(r).toString())).size).toBe(1);
    expect(await pagosDe(ordenId)).toHaveLength(1);
  });

  it('tras un rechazo, reintentar 12 veces abre un solo pago más', async () => {
    const { ordenId, referencia } = await ordenConPago(ana, venta);
    await confirmar(ana, ordenId, transaccion('DECLINED', referencia));
    const rs = await aLaVez(12, (t) => pagar(t, ordenId));
    expect(new Set(rs.map((r) => enlaceDe(r).get('reference'))).size).toBe(1);
    expect(await pagosDe(ordenId)).toHaveLength(2);
  });

  it('confirmar 12 veces mezclando estados: pagada una vez y un solo hecho', async () => {
    const { ordenId, referencia } = await ordenConPago(ana, venta);
    const rs = await aLaVez(12, (t, i) =>
      confirmar(t, ordenId, transaccion(['APPROVED', 'DECLINED', 'PENDING'][i % 3]!, referencia)),
    );
    expect(estados(rs)).toEqual({ 200: 12 });
    expect((await ver(ana, ordenId)).json).toMatchObject({ estado: 'pagada' });
    expect(await hechosDe(ordenId)).toEqual(['cobros.orden-pagada']);
    expect(await pagosDe(ordenId)).toEqual([{ estado: 'aprobado' }]);
  });

  it('pagar mientras se confirma: no queda un pago vivo en una orden pagada', async () => {
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const { ordenId, referencia } = await ordenConPago(ana, venta);
      const [confirmada, ...abiertos] = await Promise.all([
        confirmar(eva, ordenId, transaccion('APPROVED', referencia)),
        pagar(ana, ordenId),
        pagar(ana, ordenId),
      ]);
      expect(confirmada.json?.estado).toBe('pagada');
      for (const r of abiertos) expect([200, 409], r.texto).toContain(r.estado);
      expect(await pagosDe(ordenId)).toEqual([{ estado: 'aprobado' }]);
    }
  });
});

describe('topes por cuenta, desde muchas redes', () => {
  it('30 órdenes por hora, 60 pagos por hora y 40 confirmaciones por minuto', async () => {
    const uno = ana;
    const ordenId = await orden(uno, venta);
    const lanzar = async (n: number, hacer: () => ReturnType<typeof ver>) =>
      estados(await Promise.all(Array.from({ length: n }, hacer)));
    expect(await lanzar(40, () => crear(uno, pedido(ana, venta)))).toEqual({ 200: 29, 429: 11 });
    expect(await lanzar(70, () => pagar(uno, ordenId))).toEqual({ 200: 60, 429: 10 });
    expect(await lanzar(50, () => confirmar(uno, ordenId, 'no-existe'))).toEqual({
      200: 40,
      429: 10,
    });
  });
});

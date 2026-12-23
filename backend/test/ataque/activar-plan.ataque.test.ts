import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  entregar,
  estadoDe,
  esteMes,
  hechosReales,
  inventado,
  movimientosDe,
  ordenReal,
  vigenciaDe,
} from './apoyo-activar-plan';
import { avisar } from './apoyo-avisos-wompi';
import { registroDesde } from './apoyo-habitaciones';
import { type Hotel, hotelDe, sociaDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  confirmar,
  duenaNueva,
  FUGA_COBROS,
  hechosDe,
  ordenConPago,
  pagoDeHace,
  publicarVenta,
  rechaza,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Qué activa un pago y cuántas veces (#82): lo de prueba nunca, lo real una sola vez y un solo plan por hotel. */
const SIN_VIGENCIA = { desde: null, hasta: null };
let venta: Venta;
let ana: string;
let hotel: Hotel;
let marca: number;

usarIpsDesde(205);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  venta = await publicarVenta();
});
beforeEach(async () => {
  ana = await duenaNueva();
  hotel = hotelDe(ana);
});
afterAll(quitarOperadores);

describe('un pago de prueba', () => {
  it('queda pagado sin vigencia y no enciende nada, ni al repetir ni al devolverlo', async () => {
    const { ordenId, referencia } = await ordenConPago(ana, venta);
    const id = transaccion('APPROVED-VOIDED', referencia);
    const r = await confirmar(ana, ordenId, id);
    expect(r.json).toMatchObject({ estado: 'pagada', modo: 'prueba', vigencia: null });
    expect(await vigenciaDe(ordenId)).toEqual({ estado: 'pagada', ...SIN_VIGENCIA });
    const pagada = await hechosReales(ordenId);
    expect(pagada).toHaveLength(1);
    await entregar(...pagada, ...pagada);
    await avisar(id);
    expect(await vigenciaDe(ordenId)).toEqual({ estado: 'anulada', ...SIN_VIGENCIA });
    await entregar(...(await hechosReales(ordenId)));
    expect(await movimientosDe(hotel.sedeId)).toEqual([]);
  });

  it('en una orden con módulos tampoco, aunque el evento jure que fue real', async () => {
    // Una orden con un pago real rechazado y otro de prueba aprobado: manda el que se aprobó.
    const { ordenId, referencia } = await ordenReal(hotel, venta);
    await avisar(transaccion('DECLINED', referencia));
    const dePrueba = await pagoDeHace(hotel.empresaId, ordenId, 0);
    const r = await confirmar(ana, ordenId, transaccion('APPROVED', dePrueba));
    expect(r.json).toMatchObject({ estado: 'pagada', vigencia: null });
    await entregar(
      ...(await hechosReales(ordenId)),
      inventado(hotel, { ordenId, modo: 'real', modulos: ['servicios'] }),
    );
    expect(await movimientosDe(hotel.sedeId)).toEqual([]);
  });
});

describe('un pago real', () => {
  it('con 12 avisos y confirmaciones a la vez activa un mes, una sola vez', async () => {
    const eva = await sociaDe(ana);
    const { ordenId, referencia } = await ordenReal(hotel, venta);
    const id = transaccion('APPROVED', referencia);
    const rs = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        i % 2 ? avisar(id) : confirmar(i % 4 ? ana : eva, ordenId, id),
      ),
    );
    expect(rs.map((r) => r.estado)).toEqual(Array(12).fill(200));
    expect(await hechosDe(ordenId)).toEqual(['cobros.orden-pagada']);
    expect(await vigenciaDe(ordenId)).toEqual({
      estado: 'pagada',
      ...((await esteMes()) as object),
    });
    const [hecho] = await hechosReales(ordenId);
    await Promise.all(Array.from({ length: 6 }, () => entregar(hecho!)));
    const [m, ...mas] = await movimientosDe(hotel.sedeId);
    expect(mas).toEqual([]);
    expect(m).toMatchObject({ modulo: 'servicios', tipo: 'otorgar', pagoRef: ordenId });
    expect(await estadoDe(hotel.sedeId)).toBe('activo');
  });

  it('de otro monto, otra moneda o rechazado no activa', async () => {
    const { ordenId, referencia } = await ordenReal(hotel, venta);
    for (const id of [
      transaccion('APPROVED', referencia, '1'),
      transaccion('APPROVED', referencia, '14280001'),
      transaccion('USD-APPROVED', referencia),
      transaccion('DECLINED', referencia),
    ])
      expect((await avisar(id)).estado).toBe(200);
    expect(await vigenciaDe(ordenId)).toEqual({ estado: 'pendiente', ...SIN_VIGENCIA });
    expect(await hechosDe(ordenId)).toEqual([]);
    await entregar(inventado(hotel, { ordenId }));
    expect(await movimientosDe(hotel.sedeId)).toEqual([]);
  });

  it('cinco órdenes cobradas a la vez: un solo plan, y las otras no encienden y se avisa de devolver', async () => {
    const ordenes = [];
    for (let i = 0; i < 5; i += 1) ordenes.push(await ordenReal(hotel, venta));
    const desde = registroDesde().length;
    const rs = await Promise.all(ordenes.map((o) => avisar(transaccion('APPROVED', o.referencia))));
    expect(rs.map((r) => r.estado)).toEqual(Array(5).fill(200));
    const vigencias = await Promise.all(ordenes.map((o) => vigenciaDe(o.ordenId)));
    expect(vigencias.filter((v) => (v as { desde: unknown }).desde)).toHaveLength(1);
    await expect
      .poll(() => registroDesde(desde).match(/segundo plan que no activó nada/g)?.length)
      .toBe(4);
    await Promise.all(ordenes.map(async (o) => entregar(...(await hechosReales(o.ordenId)))));
    expect(await movimientosDe(hotel.sedeId)).toHaveLength(1);
  });
});

describe('el motivo del rechazo', () => {
  it('sale corto y limpio, solo a quien confirma, y no se guarda ni se registra', async () => {
    const { ordenId, referencia } = await ordenConPago(ana, venta);
    const desde = registroDesde().length;
    const r = await confirmar(ana, ordenId, transaccion('DECLINED', referencia));
    const motivo = r.json?.motivoRechazo as string;
    expect(motivo).toMatch(/^Fondos insuficientes <b>x+$/);
    expect(motivo).toHaveLength(200);
    expect(motivo).not.toMatch(/\p{C}/u);
    expect((await ver(ana, ordenId)).json).toMatchObject({ motivoRechazo: null });
    const beto = await duenaNueva();
    const ajena = await confirmar(beto, ordenId, transaccion('DECLINED', referencia));
    rechaza(ajena, 404, 'ajena', 'orden.no_encontrada');
    expect(ajena.texto).not.toContain('Fondos');
    expect(registroDesde(desde)).not.toContain('Fondos');
  });
});

it('ni llaves, ni SQL, ni tablas en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_COBROS);
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registroDesde } from './apoyo-habitaciones';
import { hotelDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  abrir,
  CENTAVOS,
  confirmar,
  confirmarCon,
  duenaNueva,
  enlaceDe,
  FUGA_COBROS,
  fotoOrden,
  hechosDe,
  orden,
  ordenConPago,
  pagar,
  pagoDe,
  pagoDeHace,
  publicarVenta,
  rechaza,
  TOTAL,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Hacer creer que se pagó (#75): lo que trae el navegador es una pista; manda lo que responde Wompi. */
let venta: Venta;
let marca: number;

usarIpsDesde(150);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  venta = await publicarVenta();
});
afterAll(async () => {
  await quitarOperadores();
});

describe('el enlace', () => {
  it('va a la página de Wompi, por el total de la orden, firmado y sin secretos ni datos del hotel', async () => {
    const t = await duenaNueva();
    const ordenId = await orden(t, venta);
    const r = await pagar(t, ordenId);
    expect(r.cabeceras['cache-control']).toBe('no-store');
    expect(new URL(r.json?.enlace as string).origin).toBe('https://checkout.wompi.co');
    const datos = enlaceDe(r);
    expect([...datos.keys()].sort()).toEqual([
      'amount-in-cents',
      'currency',
      'expiration-time',
      'public-key',
      'reference',
      'signature:integrity',
    ]);
    expect(datos.get('amount-in-cents')).toBe(CENTAVOS);
    expect(datos.get('signature:integrity')).toMatch(/^[0-9a-f]{64}$/);
    for (const dato of [
      ordenId,
      hotelDe(t).empresaId,
      hotelDe(t).sedeId,
      '@',
      'prv_',
      'integrity_',
    ])
      expect(r.texto).not.toContain(dato);
  });

  it('con otra oferta publicada no se abre un pago nuevo al precio viejo', async () => {
    const t = await duenaNueva();
    const ordenId = await orden(t, venta);
    venta = await publicarVenta();
    rechaza(await pagar(t, ordenId), 409, 'oferta vieja', 'orden.oferta_cambio');
    expect(pagoDe(await ver(t, ordenId))).toBeNull();
  });
});

describe('confirmar sin haber pagado', () => {
  it('otro monto, otra moneda, otra referencia, inexistente, sin decidir o con Wompi caído', async () => {
    const t = await duenaNueva();
    // La otra orden de la misma empresa, con un enlace ya vencido: uno vivo no dejaría abrir este pago.
    const otra = await pagoDeHace(hotelDe(t).empresaId, await orden(t, venta), 31);
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const antes = await fotoOrden(ordenId);
    for (const id of [
      transaccion('APPROVED', referencia, '14279999'),
      transaccion('APPROVED', referencia, '14280001'),
      transaccion('APPROVED', referencia, '142800'),
      transaccion('APPROVED', referencia, '0'),
      transaccion('USD-APPROVED', referencia),
      transaccion('INVENTADO', referencia),
      transaccion('CAIDA', referencia),
      'no-existe',
      referencia,
    ]) {
      const r = await confirmar(t, ordenId, id);
      expect(r.estado, `${id}: ${r.texto}`).toBe(200);
      expect(r.json, id).toMatchObject({ estado: 'pendiente', total: TOTAL });
    }
    for (const ajena of [otra, referencia.toUpperCase(), `${referencia}0`]) {
      const r = await confirmar(t, ordenId, transaccion('APPROVED', ajena));
      rechaza(r, 409, ajena, 'pago.de_otra_orden');
    }
    expect(await fotoOrden(ordenId)).toEqual(antes);
    expect(await hechosDe(ordenId)).toEqual([]);
  });

  it('sin pago abierto, o sin decir la transacción, no se paga nada', async () => {
    const t = await duenaNueva();
    const ordenId = await orden(t, venta);
    const inventada = `gta-${'0'.repeat(32)}`;
    rechaza(await confirmar(t, ordenId, transaccion('APPROVED', inventada)), 409, 'sin pago');
    await abrir(t, ordenId);
    const vacio = await confirmar(t, ordenId);
    expect(vacio.json).toMatchObject({ estado: 'pendiente', pago: { estado: 'creado' } });
    const sinCuerpo = await confirmarCon(t, ordenId);
    expect([200, 400], sinCuerpo.texto).toContain(sinCuerpo.estado);
    expect((await ver(t, ordenId)).json?.estado).toBe('pendiente');
  });
});

describe('la vida del pago', () => {
  it('rechazada y luego aprobada paga; repetir, retroceder o traer otra aprobada no cambia nada', async () => {
    const t = await duenaNueva();
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const rechazada = await confirmar(t, ordenId, transaccion('DECLINED', referencia));
    expect(rechazada.json).toMatchObject({ estado: 'pendiente', pago: { estado: 'rechazado' } });
    const pagada = await confirmar(t, ordenId, transaccion('APPROVED', referencia));
    expect(pagada.json).toMatchObject({ estado: 'pagada', pago: { estado: 'aprobado' } });
    const foto = await fotoOrden(ordenId);
    for (const id of [
      transaccion('APPROVED', referencia),
      transaccion('DECLINED', referencia),
      transaccion('PENDING', referencia),
      transaccion('APPROVED', referencia, `0${CENTAVOS}`),
      transaccion('VOIDED', referencia),
      transaccion('APPROVED', referencia, '1'),
    ])
      expect((await confirmar(t, ordenId, id)).json?.estado, id).toBe('pagada');
    rechaza(await pagar(t, ordenId), 409, 'pagar lo pagado', 'orden.cerrada');
    expect(await fotoOrden(ordenId)).toEqual(foto);
    expect(await hechosDe(ordenId)).toEqual(['cobros.orden-pagada']);
  });

  it('una transacción sin decidir bloquea otro pago y no se da por buena', async () => {
    const t = await duenaNueva();
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const r = await confirmar(t, ordenId, transaccion('PENDING', referencia));
    expect(r.json).toMatchObject({ estado: 'pendiente', pago: { estado: 'pendiente' } });
    rechaza(await pagar(t, ordenId), 409, 'otro pago', 'pago.en_proceso');
    expect((await confirmar(t, ordenId)).json?.estado).toBe('pendiente');
  });
});

it('ni llaves, ni SQL, ni tablas en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_COBROS);
});

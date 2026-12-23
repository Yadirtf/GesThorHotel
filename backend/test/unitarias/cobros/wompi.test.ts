import { createHash } from 'node:crypto';
import { Dinero } from '@gesthor/dominio';
import { describe, expect, it, vi } from 'vitest';
import { leerLlaves } from '../../../src/modulos/cobros/infraestructura/llaves-pasarela';
import { firmarPago } from '../../../src/modulos/cobros/infraestructura/firma-wompi';
import { PasarelaWompi } from '../../../src/modulos/cobros/infraestructura/pasarela-wompi';

const data = {
  id: '1-2-3',
  reference: 'gta-1',
  status: 'APPROVED',
  amount_in_cents: 11_781_000,
  currency: 'COP',
  customer_email: 'huesped@ejemplo.com',
};
const LLAVES = { publica: 'pub_test_llave', privada: 'prv_test_llave', integridad: 's' };
const responder = (cuerpo: unknown, status = 200) =>
  vi.fn<typeof fetch>(() => Promise.resolve(Response.json(cuerpo, { status })));
const consultar = (pedir: typeof fetch, id = '1-2-3') =>
  new PasarelaWompi(LLAVES, pedir).consultar(id);

describe('Wompi', () => {
  it('firma referencia, centavos, moneda, vencimiento y secreto, en ese orden', () => {
    const venceEn = new Date('2026-12-23T15:00:00.000Z');
    const firma = firmarPago(
      { referencia: 'gta-1', total: Dinero.dePesos(117_810n), venceEn },
      's',
    );
    const texto = 'gta-111781000COP2026-12-23T15:00:00.000Zs';
    expect(firma).toBe(createHash('sha256').update(texto).digest('hex'));
  });

  it('el enlace lleva lo firmado y ninguna llave privada', () => {
    const cobro = {
      referencia: 'gta-1',
      total: Dinero.dePesos(117_810n),
      venceEn: new Date('2026-12-23T15:00:00.000Z'),
    };
    const { enlace } = new PasarelaWompi(LLAVES).enlazar(cobro);
    const { origin, pathname, searchParams } = new URL(enlace);
    expect(origin + pathname).toBe('https://checkout.wompi.co/p/');
    expect(Object.fromEntries(searchParams)).toEqual({
      'public-key': 'pub_test_llave',
      currency: 'COP',
      'amount-in-cents': '11781000',
      reference: 'gta-1',
      'signature:integrity': firmarPago(cobro, 's'),
      'expiration-time': '2026-12-23T15:00:00.000Z',
    });
  });

  it('pregunta con la llave privada y devuelve solo lo que se usa', async () => {
    const pedir = responder({ data });
    expect(await consultar(pedir)).toEqual({
      id: '1-2-3',
      referencia: 'gta-1',
      estado: 'aprobado',
      monto: Dinero.dePesos(117_810n),
      motivoRechazo: null,
    });
    const [url, opciones] = pedir.mock.calls[0] ?? [];
    expect(url).toBe('https://sandbox.wompi.co/v1/transactions/1-2-3');
    expect(opciones).toMatchObject({
      headers: { authorization: 'Bearer prv_test_llave' },
      redirect: 'error',
    });
  });

  it('un id que no es de Wompi no sale; uno que no existe es null', async () => {
    const pedir = responder({}, 404);
    expect(await consultar(pedir, '../merchants')).toBeNull();
    expect(pedir).not.toHaveBeenCalled();
    expect(await consultar(pedir)).toBeNull();
  });

  it('otra moneda llega sin monto', async () => {
    const r = await consultar(responder({ data: { ...data, currency: 'USD' } }));
    expect(r?.monto).toBeNull();
  });

  it.each([
    ['tal cual', 'Fondos insuficientes', 'Fondos insuficientes'],
    ['en una línea y sin caracteres de control', ' Sin\u0000\n cupo\u202e ', 'Sin cupo'],
    ['recortado', '🙂'.repeat(500), '🙂'.repeat(200)],
    ['vacío', '  ', null],
    ['que no es un texto', { a: 1 }, null],
  ])('el motivo de un rechazo, %s', async (_caso, status_message, esperado) => {
    const rechazo = { ...data, status: 'DECLINED', status_message };
    expect(await consultar(responder({ data: rechazo }))).toMatchObject({
      estado: 'rechazado',
      motivoRechazo: esperado,
    });
    const aprobada = await consultar(responder({ data: { ...rechazo, status: 'APPROVED' } }));
    expect(aprobada?.motivoRechazo).toBeNull();
  });

  it.each([
    ['una falla', {}, 500],
    ['un estado nuevo', { data: { ...data, status: 'OTRO' } }, 200],
    ['otra transacción', { data: { ...data, id: '9' } }, 200],
  ])('ante %s falla sin copiar los datos de quien paga', async (_caso, cuerpo, estado) => {
    const error = await consultar(responder(cuerpo, estado)).catch((e: unknown) => String(e));
    expect(error).toMatch(/^Error: Wompi/);
    expect(error).not.toContain('huesped@');
  });

  it('solo abre con las tres llaves de prueba', () => {
    const buenas = {
      publica: 'pub_test_12345678',
      privada: 'prv_test_12345678',
      integridad: 'test_integrity_12345678',
    };
    expect(leerLlaves(buenas)).toEqual({ llaves: buenas });
    expect(leerLlaves({ ...buenas, publica: 'pub_prod_12345678', integridad: '' })).toEqual({
      malas: ['publica', 'integridad'],
    });
  });
});

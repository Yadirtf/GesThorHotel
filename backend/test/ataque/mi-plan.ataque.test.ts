import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { ordenReal } from './apoyo-activar-plan';
import { avisar } from './apoyo-avisos-wompi';
import { entrarCon, limpiarDispositivos, marcado } from './apoyo-dispositivos';
import { estados, registroDesde } from './apoyo-habitaciones';
import { type Hotel, hotelDe } from './apoyo-hotel-nuevo';
import { enviar, quitarOperadores } from './apoyo-oferta';
import {
  confirmar,
  degradar,
  duenaNueva,
  FUGA_COBROS,
  ordenConPago,
  promover,
  publicarVenta,
  rechaza,
  suSede,
  TOTAL,
  transaccion,
  type Venta,
} from './apoyo-ordenes-plan';
import { abrirConPin, personaConPin } from './apoyo-pin';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién mira el plan del hotel (#82) y qué más se le escapa: solo el dueño, con contraseña, y solo el suyo. */
const MI_PLAN = '/api/v1/mi-plan';
const { hotelA } = inject('entorno');
const NADA = { plan: null, ordenEnProceso: null, ultimoPago: null };
let venta: Venta;
let ana: string;
let hotel: Hotel;
let referencia: string;
let ordenId: string;
let marca: number;

usarIpsDesde(160);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  venta = await publicarVenta();
  ana = await duenaNueva();
  hotel = hotelDe(ana);
  ({ ordenId, referencia } = await ordenReal(hotel, venta));
  await avisar(transaccion('APPROVED', referencia));
});
afterAll(async () => {
  await quitarOperadores();
  await limpiarDispositivos();
  await degradar();
});
const mirar = (token: string | null, resto = '', cabeceras = suSede(token)) =>
  enviar(token, 'GET', MI_PLAN + resto, undefined, cabeceras);

describe('quién entra', () => {
  it('sin sesión o con el token alterado: 401', async () => {
    const [cabeza, cuerpo, firma] = ana.split('.') as [string, string, string];
    const claims = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    const otra = Buffer.from(JSON.stringify({ ...claims, empresaId: hotelA.empresaId }));
    const sinFirma = Buffer.from('{"alg":"none"}').toString('base64url');
    for (const token of [
      null,
      'a.b.c',
      `${sinFirma}.${cuerpo}.`,
      `${cabeza}.${otra.toString('base64url')}.${firma}`,
    ])
      rechaza(await mirar(token), 401, String(token));
  });

  it('administrador, recepción y sesión de PIN, aunque la vuelvan dueña: 403', async () => {
    for (const persona of [hotelA.administrador, hotelA.recepcion])
      rechaza(await mirar((await entrarCon(persona)).token), 403, 'sin ser dueño');
    const dueno = (await entrarCon(hotelA)).token;
    expect((await mirar(dueno)).estado).toBe(200);
    const caja = await marcado(dueno);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    rechaza(await mirar(token), 403, 'con PIN', 'cuenta.requiere_contrasena');
    await promover(luis.cuentaId);
    expect([401, 403]).toContain((await mirar(token)).estado);
  });

  it('otro hotel no lo ve, ni pidiéndolo por la consulta o las cabeceras', async () => {
    const beto = await duenaNueva();
    expect((await mirar(beto)).json).toEqual(NADA);
    const ajena = `?empresaId=${hotel.empresaId}&ordenId=${ordenId}`;
    const r = await mirar(beto, ajena, { ...suSede(beto), 'X-Gesthor-Empresa': hotel.empresaId });
    expect([200, 400]).toContain(r.estado);
    if (r.estado === 200) expect(r.json).toEqual(NADA);
    const conSede = await mirar(beto, '', { 'X-Gesthor-Sede': hotel.sedeId });
    rechaza(conSede, 403, 'sede ajena');
  });

  it('solo se lee: ningún otro método existe', async () => {
    const cuerpo = { ordenId, hasta: '2099-01-01' };
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE'])
      expect((await enviar(ana, metodo, MI_PLAN, cuerpo, suSede(ana))).estado, metodo).toBe(404);
  });
});

describe('qué dice', () => {
  it('el plan y nada interno: ni empresa, ni pagos, ni quién pagó', async () => {
    const r = await mirar(ana);
    expect(r.estado).toBe(200);
    expect(r.cabeceras['cache-control']).toBe('no-store');
    const plan = r.json?.plan as Record<string, unknown>;
    expect(Object.keys(r.json!).sort()).toEqual(['ordenEnProceso', 'plan', 'ultimoPago']);
    expect(Object.keys(plan).sort()).toEqual([
      'desde',
      'estado',
      'nombre',
      'sedes',
      'total',
      'ultimoDia',
    ]);
    expect(plan).toMatchObject({ estado: 'vigente', total: TOTAL });
    expect(plan.sedes).toEqual([
      { sedeId: hotel.sedeId, habitaciones: 20, modulos: ['servicios'] },
    ]);
    for (const dato of [hotel.empresaId, referencia, 'gta-', 'APPROVED', '@'])
      expect(r.texto).not.toContain(dato);
  });

  it('una orden de prueba pagada no aparece como plan, y la que se está pagando solo a su hotel', async () => {
    const beto = await duenaNueva();
    const suya = await ordenConPago(beto, venta);
    expect((await mirar(beto)).json).toEqual({
      plan: null,
      ordenEnProceso: { ordenId: suya.ordenId },
      ultimoPago: null,
    });
    expect((await mirar(ana)).texto).not.toContain(suya.ordenId);
    await confirmar(beto, suya.ordenId, transaccion('APPROVED', suya.referencia));
    expect((await mirar(beto)).json).toEqual(NADA);
  });

  it('una ráfaga desde una red se corta a las 120 por minuto', async () => {
    const desde = 255 * 256 - ipNueva();
    const cabeceras = { Authorization: `Bearer ${ana}`, ...suSede(ana) };
    const rs = await Promise.all(
      Array.from({ length: 140 }, () => pedir('GET', MI_PLAN, { cabeceras, desde })),
    );
    expect(estados(rs)).toEqual({ 200: 120, 429: 20 });
  });
});

it('ni llaves, ni SQL, ni tablas en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_COBROS);
  expect(registroDesde(marca)).not.toContain(hotel.empresaId);
});

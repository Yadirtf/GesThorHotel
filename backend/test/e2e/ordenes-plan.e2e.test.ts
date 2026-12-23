import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RELOJ } from '../../src/compartido/aplicacion/puertos/reloj';
import { REPOSITORIO_ORDENES } from '../../src/modulos/cobros/aplicacion/puertos/ordenes';
import { LECTOR_MI_PLAN } from '../../src/modulos/cobros/aplicacion/puertos/mi-plan';
import { PASARELA } from '../../src/modulos/cobros/aplicacion/puertos/pasarela';
import { VENTA } from '../../src/modulos/cobros/aplicacion/puertos/venta';
import { Dinero } from '@gesthor/dominio';
import { ordenesEnMemoria, pasarelaFalsa, ventaDe } from '../unitarias/cobros/ordenes-en-memoria';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { ESENCIAL } from '../unitarias/oferta-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Pagar el plan por HTTP (#75, ADR-0021). */
const RUTA = '/api/v1/ordenes-plan';
const ordenId = '99999999-9999-4999-8999-999999999999';
const memoria = ordenesEnMemoria();
const { pasarela, transacciones } = pasarelaFalsa();
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const miPlan = { contratada: null, ordenEnProceso: null as string | null };

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_ORDENES, useValue: memoria.repositorio },
    { provide: LECTOR_MI_PLAN, useValue: { leer: () => Promise.resolve(miPlan) } },
    { provide: PASARELA, useValue: pasarela },
    { provide: VENTA, useValue: ventaDe({ numero: 1 }) },
    { provide: RELOJ, useValue: { ahora: () => new Date('2026-12-23T15:00:00Z') } },
  ]);
  app = a.app;
});
beforeEach(() => entraComo('dueno'));
afterAll(() => app.close());

const entraComo = (rol: 'dueno' | 'administrador') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: rol === 'dueno',
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const crear = (cambios: object = {}) =>
  a.con(a.api.post(RUTA)).send({
    ordenId,
    oferta: 1,
    planId: ESENCIAL.planId,
    sedes: [{ sedeId: SEDE_1, habitaciones: 20, modulos: [] }],
    ...cambios,
  });
const pagar = (id = ordenId) => a.con(a.api.post(`${RUTA}/${id}/pagos`));
const confirmar = (cuerpo: object) =>
  a.con(a.api.post(`${RUTA}/${ordenId}/confirmacion`)).send(cuerpo);

const ORDEN = {
  ordenId,
  oferta: 1,
  planId: ESENCIAL.planId,
  planNombre: 'Esencial',
  sedes: [{ sedeId: SEDE_1, habitaciones: 20, modulos: [] }],
  subtotal: '120000.00',
  iva: '22800.00',
  total: '142800.00',
  estado: 'pendiente',
  modo: 'prueba',
  vigencia: null,
  motivoRechazo: null,
  pago: null,
};

describe('pagar el plan', () => {
  it('se crea, se va a pagar, se confirma con la pasarela y queda pagada', async () => {
    const creada = await crear().expect(200, ORDEN);
    expect(creada.headers['cache-control']).toBe('no-store');
    const pago = (await pagar().expect(200)).body as { enlace: string };
    expect(pago).toEqual({
      enlace: expect.stringMatching(/\?reference=gta-[0-9a-f]{32}$/) as string,
      venceEn: '2026-12-23T15:30:00.000Z',
    });
    const referencia = new URL(pago.enlace).searchParams.get('reference') ?? '';
    transacciones.set('tx-1', {
      id: 'tx-1',
      referencia,
      estado: 'aprobado',
      monto: Dinero.dePesos(142_800n),
      motivoRechazo: null,
    });
    const r = await confirmar({ transaccionId: 'tx-1' }).expect(200);
    expect(r.body).toMatchObject({ estado: 'pagada', pago: { estado: 'aprobado' } });
    await a.con(a.api.get(`${RUTA}/${ordenId}`)).expect(200, r.body as object);
    expect((await pagar().expect(409)).body).toMatchObject({ codigo: 'orden.cerrada' });
  });

  it.each([
    ['un precio', { total: '1000.00' }],
    [
      'un precio en una sede',
      { sedes: [{ sedeId: SEDE_1, habitaciones: 20, modulos: [], precio: '1' }] },
    ],
    ['sin sedes', { sedes: [] }],
    ['media habitación', { sedes: [{ sedeId: SEDE_1, habitaciones: 1.5, modulos: [] }] }],
    ['una sede sin decir cuál', { sedes: [{ habitaciones: 20, modulos: [] }] }],
    ['un id cualquiera', { ordenId: 'x' }],
  ])('%s en el pedido da 400', async (_caso, cambios) => {
    await crear(cambios).expect(400);
  });

  it('una oferta que ya no es la vigente da 409, y una orden ajena 404', async () => {
    const r = await crear({ ordenId: SEDE_1, oferta: 7 }).expect(409);
    expect(r.body).toMatchObject({ codigo: 'orden.oferta_cambio' });
    await pagar(SEDE_1).expect(404);
    await a.con(a.api.get(`${RUTA}/${SEDE_1}`)).expect(404);
  });

  it('el estado no se puede dictar desde el navegador', async () => {
    await confirmar({ transaccionId: 'tx-1', estado: 'aprobado' }).expect(400);
    await confirmar({ transaccionId: '../../merchants' }).expect(400);
  });

  it('«mi plan» lleva de vuelta al pago', async () => {
    miPlan.ordenEnProceso = ordenId;
    const r = await a.con(a.api.get('/api/v1/mi-plan')).expect(200);
    expect(r.body).toEqual({ plan: null, ordenEnProceso: { ordenId } });
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('es solo del dueño', async () => {
    entraComo('administrador');
    const miPlanDeOtro = a.con(a.api.get('/api/v1/mi-plan'));
    for (const r of [crear(), pagar(), confirmar({}), miPlanDeOtro]) await r.expect(403);
  });
});

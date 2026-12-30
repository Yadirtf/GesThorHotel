import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RELOJ } from '../../src/compartido/aplicacion/puertos/reloj';
import { VERIFICADOR_OPERADOR } from '../../src/compartido/aplicacion/puertos/verificador-operador';
import { BUSCADOR_HOTELES } from '../../src/modulos/empresas';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { LECTOR_DERECHOS } from '../../src/modulos/suscripciones/aplicacion/puertos/lector-derechos';
import { SEDE_1, SEDE_2 } from '../unitarias/empresas/equipo-en-memoria';
import { derechosEnMemoria, FUENTE } from '../unitarias/suscripciones/derechos-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Pruebas y regalos de módulos por HTTP (#74, ADR-0011): la consola y el aviso al dueño. */
const NIT = '899999068';
const HOTEL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ENCONTRADO = {
  hotelId: HOTEL,
  nit: NIT,
  razonSocial: 'Hotel Sol SAS',
  registradoEn: new Date('2026-12-01T15:00:00Z'),
  sedes: [{ sedeId: SEDE_1, nombre: 'Centro' }],
};
let ahora = new Date('2026-12-14T15:00:00Z');
let operador = true;
const memoria = derechosEnMemoria(() => ahora);
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: LECTOR_DERECHOS, useValue: memoria.repositorio },
    { provide: CambiarDerechos, useValue: new CambiarDerechos(memoria.repositorio, FUENTE) },
    { provide: RELOJ, useValue: { ahora: () => ahora } },
    { provide: VERIFICADOR_OPERADOR, useValue: { esOperador: () => Promise.resolve(operador) } },
    {
      provide: BUSCADOR_HOTELES,
      useValue: {
        porNit: (_s: unknown, nit: { base: string }) =>
          Promise.resolve(nit.base === NIT ? ENCONTRADO : null),
        porId: (_s: unknown, id: string) => Promise.resolve(id === HOTEL ? ENCONTRADO : null),
      },
    },
  ]);
  app = a.app;
});
beforeEach(() => {
  operador = true;
  ahora = new Date('2026-12-14T15:00:00Z');
  memoria.movimientos.length = 0;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }],
  });
});
afterAll(() => app.close());

const buscar = (cuerpo: object) =>
  a.con(a.api.post('/api/v1/consola/hoteles/consultas')).send(cuerpo);
const dar = (cambios: object = {}) =>
  a.con(a.api.post('/api/v1/consola/cortesias')).send({
    solicitudId: '99999999-9999-4999-8999-999999999999',
    hotelId: HOTEL,
    sedeId: SEDE_1,
    modulos: ['servicios'],
    origen: 'prueba',
    dias: 15,
    motivo: 'Quiere probarlo',
    ...cambios,
  });
const conModulos = (...modulos: object[]) => ({
  hotelId: HOTEL,
  nit: NIT,
  razonSocial: 'Hotel Sol SAS',
  sedes: [{ sedeId: SEDE_1, nombre: 'Centro', modulos }],
});
const SERVICIOS = {
  modulo: 'servicios',
  estado: 'activo',
  origen: 'prueba',
  venceEn: '2026-12-29T05:00:00.000Z',
};

describe('la consola da pruebas y regalos', () => {
  it('busca por NIT, da el módulo y lo muestra; repetir la solicitud no cambia nada', async () => {
    const r = await buscar({ nit: '899.999.068' }).expect(200);
    expect(r.body).toEqual(conModulos());
    expect(r.headers['cache-control']).toBe('no-store');
    await dar().expect(200, conModulos(SERVICIOS));
    await dar().expect(200, conModulos(SERVICIOS));
    expect(memoria.movimientos).toHaveLength(1);
  });

  it.each([
    [404, 'consola.hotel_inexistente', { hotelId: SEDE_2 }],
    [404, 'consola.sede_no_encontrada', { sedeId: SEDE_2 }],
    [400, 'derecho.motivo_invalido', { motivo: '   ' }],
    [400, 'derecho.dias_excedidos', { dias: 31 }],
    [400, 'derecho.modulo_desconocido', { modulos: ['casino'] }],
    [400, 'derecho.nucleo_implicito', { modulos: ['nucleo'] }],
    [409, 'derecho.dependencia_faltante', { modulos: ['lavanderia'] }],
  ])('responde %i %s', async (estado, codigo, cambios) => {
    expect((await dar(cambios).expect(estado)).body).toMatchObject({ codigo });
    expect(memoria.movimientos).toEqual([]);
  });

  it.each([
    { origen: 'suscripcion' },
    { modulos: [] },
    { dias: 1.5 },
    { solicitudId: 'x' },
    { empresaId: HOTEL },
    { nit: NIT },
    { hotelId: 'x' },
    { venceEn: null },
  ])('no acepta %j', async (cambios) => {
    await dar(cambios).expect(400);
  });

  const retirar = (cambios: object = {}) =>
    a.con(a.api.post('/api/v1/consola/cortesias/retiros')).send({
      hotelId: HOTEL,
      sedeId: SEDE_1,
      modulos: [{ modulo: 'servicios', venceEn: SERVICIOS.venceEn }],
      motivo: 'Ya no lo quiere',
      ...cambios,
    });

  it.each([
    { modulos: [] },
    { modulos: ['servicios'] },
    { modulos: [{ modulo: 'servicios', venceEn: 'mañana' }] },
    { motivo: '' },
    { hotelId: 'x' },
    { origen: 'suscripcion' },
  ])('no retira con %j', async (cambios) => {
    await retirar(cambios).expect(400);
  });

  it('un NIT mal escrito o sin registrar lo dice', async () => {
    expect((await buscar({ nit: 'hotel' }).expect(400)).body).toMatchObject({
      codigo: 'consola.nit_invalido',
    });
    expect((await buscar({ nit: '900373115' }).expect(404)).body).toMatchObject({
      codigo: 'consola.hotel_no_encontrado',
    });
  });

  it('una prueba ya usada es un choque; retirarla la deja en solo lectura, y con otro vencimiento o sin permiso, no', async () => {
    await dar().expect(200);
    const otra = { solicitudId: '88888888-8888-4888-8888-888888888888', dias: 30 };
    expect((await dar(otra).expect(409)).body).toMatchObject({ codigo: 'derecho.prueba_ya_usada' });
    const vencido = [{ modulo: 'servicios', venceEn: '2026-12-30T05:00:00.000Z' }];
    expect((await retirar({ modulos: vencido }).expect(409)).body).toMatchObject({
      codigo: 'derecho.cambio_entretanto',
    });
    operador = false;
    await retirar().expect(403);
    operador = true;
    ahora = new Date('2026-12-14T15:05:00Z');
    const enLectura = conModulos({ modulo: 'servicios', estado: 'solo-lectura' });
    expect((await retirar().expect(200)).body).toMatchObject(enLectura);
    expect((await retirar().expect(200)).body).toMatchObject(enLectura);
    expect(memoria.movimientos).toHaveLength(2);
  });

  it('quien no es operador no busca ni da nada', async () => {
    operador = false;
    for (const r of [buscar({ nit: NIT }), dar()]) {
      expect((await r.expect(403)).body).toMatchObject({ codigo: 'consola.solo_operador' });
    }
  });
});

describe('el aviso al dueño', () => {
  const avisos = () => a.con(a.api.get('/api/v1/avisos-de-modulos'));

  it('sale 7 días antes de que termine y dice cuándo', async () => {
    await dar().expect(200);
    await avisos().expect(200, { avisos: [] });
    ahora = new Date('2026-12-23T15:00:00Z');
    const aviso = {
      sedeId: SEDE_1,
      modulo: 'servicios',
      origen: 'prueba',
      venceEn: SERVICIOS.venceEn,
    };
    await avisos().expect(200, { avisos: [{ ...aviso, tipo: 'por-vencer' }] });
    ahora = new Date('2026-12-30T15:00:00Z');
    await avisos().expect(200, { avisos: [{ ...aviso, tipo: 'vencido' }] });
  });

  it('solo lo ve el dueño', async () => {
    a.darAccesos({
      miembroId: MIEMBRO,
      esDueno: false,
      sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'administrador' }],
    });
    await avisos().expect(403);
  });
});

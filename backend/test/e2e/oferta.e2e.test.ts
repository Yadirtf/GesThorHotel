import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { VERIFICADOR_OPERADOR } from '../../src/compartido/aplicacion/puertos/verificador-operador';
import { REPOSITORIO_OFERTAS } from '../../src/modulos/oferta/aplicacion/puertos/ofertas';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { CON_FACTURA, ESENCIAL, ofertasEnMemoria } from '../unitarias/oferta-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Planes de la plataforma por HTTP (#219, ADR-0020): lo público y la consola. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
let operador = true;
const { repositorio } = ofertasEnMemoria();

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_OFERTAS, useValue: repositorio },
    {
      provide: VERIFICADOR_OPERADOR,
      useValue: { esOperador: () => Promise.resolve(operador) },
    },
  ]);
  app = a.app;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }],
  });
});
afterAll(() => app.close());

const CONSOLA = '/api/v1/consola/oferta';
const guardar = (cuerpo: object) => a.con(a.api.put(`${CONSOLA}/borrador`)).send(cuerpo);
const publicar = (revision: unknown) =>
  a.con(a.api.post(`${CONSOLA}/publicaciones`)).send({ revision });
const publica = () => a.api.get('/api/v1/oferta');

describe('la oferta de planes por HTTP', () => {
  it('nada se ve hasta publicar; después, solo lo publicado', async () => {
    expect((await publica().expect(404)).body).toMatchObject({ codigo: 'oferta.sin_publicar' });
    const inicial = await a.con(a.api.get(CONSOLA)).expect(200);
    expect(inicial.body).toEqual({
      borrador: { revision: 1, planes: [ESENCIAL], sueltos: [] },
      publicada: null,
    });
    await publicar(1).expect(200, { numero: 1 });
    await publicar(1).expect(200, { numero: 1 });
    await guardar({
      revision: 1,
      planes: [{ ...ESENCIAL, precioHabitacion: '6500' }, CON_FACTURA],
      sueltos: [{ modulo: 'facturacion-electronica', precio: '39000' }],
    }).expect(200, { revision: 2 });
    const r = await publica().expect(200);
    expect(r.body).toEqual({
      numero: 1,
      publicadaEn: '2026-12-23T15:00:00.000Z',
      planes: [ESENCIAL],
      sueltos: [],
    });
    expect(r.headers['cache-control']).toBe('public, max-age=60');
    await publicar(2).expect(200, { numero: 2 });
    expect((await publica()).body).toMatchObject({
      planes: [{ precioHabitacion: '6500.00' }, { nombre: 'Con factura' }],
    });
  });

  it('una pestaña vieja no pisa a la otra ni publica lo que no se revisó', async () => {
    for (const r of [
      await guardar({ revision: 1, planes: [ESENCIAL], sueltos: [] }).expect(409),
      await publicar(1).expect(409),
    ]) {
      expect(r.body).toMatchObject({ codigo: 'oferta.borrador_cambio' });
    }
  });

  it('dice qué campo de qué plan está mal', async () => {
    const planes = [ESENCIAL, { ...CON_FACTURA, nombre: 'esencial', precioHabitacion: '60000000' }];
    const r = await guardar({ revision: 2, planes, sueltos: [] }).expect(400);
    expect(r.body).toMatchObject({
      codigo: 'oferta.invalida',
      campos: {
        'planes.1.nombre': 'Ya hay un plan con ese nombre',
        'planes.1.precioHabitacion':
          'Escribe un valor entre $\u00a01.000 y $\u00a0100.000, sin centavos',
      },
    });
    await guardar({ revision: 2, planes, sueltos: [], publicar: true }).expect(400);
    await guardar({ revision: '2', planes: [ESENCIAL], sueltos: [] }).expect(400);
    await publicar(1.5).expect(400);
  });

  it.each([
    ['sin planes', [], 'oferta.sin_planes'],
    ['solo con planes en camino', [CON_FACTURA], 'oferta.ninguno_disponible'],
    [
      'recomendando uno en camino',
      [
        { ...ESENCIAL, recomendado: false },
        { ...CON_FACTURA, recomendado: true },
      ],
      'oferta.recomendado_en_camino',
    ],
  ])('no se publica %s', async (_caso, planes, codigo) => {
    const { revision } = (await repositorio.paraEditar()).borrador;
    await guardar({ revision, planes, sueltos: [] }).expect(200);
    expect((await publicar(revision + 1).expect(409)).body).toMatchObject({ codigo });
  });

  it('el dueño de un hotel no entra a la consola, y sin sesión menos', async () => {
    operador = false;
    for (const peticion of [
      a.con(a.api.get(CONSOLA)),
      guardar({ revision: 1, planes: [], sueltos: [] }),
      publicar(1),
    ]) {
      expect((await peticion.expect(403)).body).toMatchObject({ codigo: 'consola.solo_operador' });
    }
    await a.api.get(CONSOLA).expect(401);
  });
});

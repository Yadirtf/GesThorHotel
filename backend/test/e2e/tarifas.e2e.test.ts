import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPOSITORIO_TARIFAS } from '../../src/modulos/tarifas/aplicacion/puertos/tarifario';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { tarifasEnMemoria, uuid } from '../unitarias/tarifas/tarifas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de tarifas sobre HTTP (#71), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const memoria = tarifasEnMemoria();
type Rol = 'administrador' | 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador';
const conRol = (rol: Rol) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_TARIFAS, useValue: memoria.repositorio },
  ]);
  app = a.app;
  conRol('administrador');
});
afterAll(() => app.close());

const FIN_DE_ANO = {
  temporadaId: uuid(10),
  nombre: 'Fin de año',
  desde: '2026-12-15',
  hasta: '2027-01-15',
  precios: [{ tipoId: uuid(1), precio: '180000' }],
};
type Metodo = 'get' | 'post' | 'patch' | 'delete';
const pedir = (metodo: Metodo, ruta: string, cuerpo?: object) =>
  a.con(a.api[metodo](`/api/v1${ruta}`), SEDE_1).send(cuerpo);
const TEMPORADA = `/temporadas/${uuid(10)}`;

describe('tarifas por HTTP', () => {
  it('pone precios, crea una temporada y lo ve todo; los montos viajan como texto', async () => {
    const precios = [{ tipoId: uuid(1), precio: '120000' }];
    const base = await pedir('patch', '/tarifas', { precios }).expect(200);
    expect(base.body).toEqual({
      base: [{ tipoId: uuid(1), precio: '120000.00', porPersonas: null }],
    });
    await pedir('post', '/temporadas', FIN_DE_ANO).expect(201);
    await pedir('post', '/temporadas', FIN_DE_ANO).expect(201);
    const r = await pedir('get', '/tarifas').expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toEqual({
      hoy: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as string,
      base: [{ tipoId: uuid(1), precio: '120000.00', porPersonas: null }],
      temporadas: [
        {
          ...FIN_DE_ANO,
          estanciaMinima: null,
          precios: [{ tipoId: uuid(1), precio: '180000.00', porPersonas: null }],
        },
      ],
      planes: [],
    });
  });

  it('marca el campo que falla', async () => {
    const malos = [
      { tipoId: uuid(1), precio: '120000' },
      { tipoId: uuid(2), precio: '120' },
    ];
    const r = await pedir('patch', '/tarifas', { precios: malos }).expect(400);
    expect(r.body).toMatchObject({
      codigo: 'tarifa.precio_invalido',
      campos: { 'precios.1.precio': expect.any(String) as string },
    });
    const cruzada = { ...FIN_DE_ANO, temporadaId: uuid(11), desde: '2027-01-15' };
    const choque = await pedir('post', '/temporadas', cruzada).expect(409);
    expect(choque.body).toMatchObject({
      codigo: 'temporada.cruzada',
      campos: { desde: expect.any(String) as string, hasta: expect.any(String) as string },
    });
    await pedir('patch', TEMPORADA, { hasta: '2026-12-01' }).expect(400);
  });

  it('un monto como número, campos de más o un id raro se rechazan', async () => {
    const numero = { precios: [{ tipoId: uuid(1), precio: 120000 }] };
    await pedir('patch', '/tarifas', numero).expect(400);
    await pedir('patch', '/tarifas', { precios: [], sedeId: uuid(5) }).expect(400);
    await pedir('patch', '/temporadas/no-es-uuid', { nombre: 'Otra' }).expect(404);
    await pedir('delete', `/temporadas/${uuid(99)}`).expect(404);
  });

  it('cobra según las personas; una app anterior no lo vuelve fijo sin querer', async () => {
    const porPersonas = { una: '90000', adicional: { incluidas: 2, precio: '40000' } };
    const pago = { tipoId: uuid(3), precio: '120000' };
    const r = await pedir('patch', '/tarifas', { precios: [{ ...pago, porPersonas }] }).expect(200);
    expect((r.body as { base: unknown[] }).base).toContainEqual({
      tipoId: uuid(3),
      precio: '120000.00',
      porPersonas: { una: '90000.00', adicional: { incluidas: 2, precio: '40000.00' } },
    });
    const vieja = await pedir('patch', '/tarifas', { precios: [pago] }).expect(409);
    expect(vieja.body).toMatchObject({
      codigo: 'tarifa.cobra_por_personas',
      campos: { 'precios.0.precio': expect.any(String) as string },
    });
    const cara = { ...pago, porPersonas: { una: '120000', adicional: null } };
    const mal = await pedir('patch', '/tarifas', { precios: [cara] }).expect(400);
    expect(mal.body).toMatchObject({
      codigo: 'tarifa.una_no_menor',
      campos: { 'precios.0.porPersonas.una': expect.any(String) as string },
    });
    for (const raro of [
      { una: 90000, adicional: null },
      { una: '90000' },
      { una: '90000', adicional: null, ninos: '1' },
      { una: null, adicional: { incluidas: '2', precio: '40000' } },
    ]) {
      await pedir('patch', '/tarifas', { precios: [{ ...pago, porPersonas: raro }] }).expect(400);
    }
    const fijo = { ...pago, porPersonas: null };
    await pedir('patch', '/tarifas', { precios: [fijo] }).expect(200);
    await pedir('patch', '/tarifas', { precios: [pago] }).expect(200);
  });

  it('la estancia mínima se pone y se quita; lo que no es un número entero de noches, no', async () => {
    const r = await pedir('patch', TEMPORADA, { estanciaMinima: 3 }).expect(200);
    expect(r.body).toMatchObject({ estanciaMinima: 3 });
    for (const mala of [1, 31, 2.5]) {
      const mal = await pedir('patch', TEMPORADA, { estanciaMinima: mala }).expect(400);
      expect(mal.body).toMatchObject({
        codigo: 'temporada.estancia_invalida',
        campos: { estanciaMinima: expect.any(String) as string },
      });
    }
    for (const rara of ['3', true, [3]]) {
      await pedir('patch', TEMPORADA, { estanciaMinima: rara }).expect(400);
    }
    const otra = await pedir('patch', TEMPORADA, { nombre: 'Fin de año' }).expect(200);
    expect(otra.body).toMatchObject({ estanciaMinima: 3 });
    const sin = await pedir('patch', TEMPORADA, { estanciaMinima: null }).expect(200);
    expect(sin.body).toMatchObject({ estanciaMinima: null });
  });

  it('edita y elimina', async () => {
    const r = await pedir('patch', TEMPORADA, { nombre: 'Navidad' }).expect(200);
    expect(r.body).toMatchObject({ nombre: 'Navidad', desde: '2026-12-15' });
    await pedir('delete', TEMPORADA).expect(204);
    await pedir('delete', TEMPORADA).expect(404);
  });

  it('nadie más que el dueño y el administrador', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await pedir('get', '/tarifas').expect(403);
      await pedir('patch', '/tarifas', { precios: [] }).expect(403);
      await pedir('post', '/temporadas', FIN_DE_ANO).expect(403);
      await pedir('patch', TEMPORADA, { nombre: 'Otra' }).expect(403);
      await pedir('delete', TEMPORADA).expect(403);
    }
  });
});

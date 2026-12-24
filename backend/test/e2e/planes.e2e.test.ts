import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPOSITORIO_TARIFAS } from '../../src/modulos/tarifas/aplicacion/puertos/tarifario';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { tarifasEnMemoria, uuid } from '../unitarias/tarifas/tarifas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de planes sobre HTTP (#79), con la sede en memoria. */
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

type Metodo = 'get' | 'post' | 'patch';
const pedir = (metodo: Metodo, ruta: string, cuerpo?: object) =>
  a.con(a.api[metodo](`/api/v1${ruta}`), SEDE_1).send(cuerpo);
const DESAYUNO = {
  planId: uuid(50),
  nombre: 'Con desayuno',
  suplemento: '20000',
  descuento: null,
  noReembolsable: false,
};
const PLAN = `/planes/${uuid(50)}`;

describe('planes por HTTP', () => {
  it('se crea sin repetirse, se ajusta, se ve en las tarifas y se archiva', async () => {
    const guardado = { ...DESAYUNO, suplemento: '20000.00', convenio: false };
    const r = await pedir('post', '/planes', DESAYUNO).expect(201);
    expect(r.body).toEqual(guardado);
    await pedir('post', '/planes', DESAYUNO).expect(201);
    const ajuste = { suplemento: null, descuento: 10 };
    await pedir('patch', PLAN, ajuste).expect(200, { ...guardado, ...ajuste });
    const vistas = await pedir('get', '/tarifas').expect(200);
    expect((vistas.body as { planes: unknown }).planes).toEqual([{ ...guardado, ...ajuste }]);
    await pedir('post', `${PLAN}/archivar`).expect(204);
    await pedir('post', `${PLAN}/archivar`).expect(204);
    await pedir('patch', PLAN, ajuste).expect(404);
  });

  it('marca el campo que falla y rechaza lo que no se puede cambiar', async () => {
    const otro = { ...DESAYUNO, planId: uuid(51) };
    for (const [cambio, codigo, campo] of [
      [{ nombre: ' x ' }, 'plan.nombre_invalido', 'nombre'],
      [{ suplemento: '999' }, 'plan.suplemento_invalido', 'suplemento'],
      [{ descuento: 51 }, 'plan.descuento_invalido', 'descuento'],
    ] as const) {
      const r = await pedir('post', '/planes', { ...otro, ...cambio }).expect(400);
      expect(r.body).toMatchObject({ codigo, campos: { [campo]: expect.any(String) as string } });
    }
    await pedir('post', '/planes', { ...otro, suplemento: 20000 }).expect(400);
    await pedir('post', '/planes', { ...otro, sedeId: uuid(9) }).expect(400);
    await pedir('patch', PLAN, { suplemento: null, descuento: 5, nombre: 'Otro' }).expect(400);
    await pedir('patch', '/planes/no-es-uuid', { suplemento: null, descuento: 5 }).expect(404);
  });

  it('solo quien define precios', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await pedir('post', '/planes', DESAYUNO).expect(403);
      await pedir('patch', PLAN, { suplemento: null, descuento: 5 }).expect(403);
      await pedir('post', `${PLAN}/archivar`).expect(403);
    }
    conRol('administrador');
  });
});

import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPOSITORIO_IMPORTACIONES } from '../../src/modulos/habitaciones/aplicacion/puertos/importaciones';
import { REPOSITORIO_INVENTARIO } from '../../src/modulos/habitaciones/aplicacion/puertos/inventario';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { importacionesEnMemoria } from '../unitarias/habitaciones/importaciones-en-memoria';
import { inventarioEnMemoria, tipo, uuid } from '../unitarias/habitaciones/inventario-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Carga de habitaciones desde Excel sobre HTTP (#78), con la sede en memoria. */
const RUTA = '/api/v1/habitaciones/importaciones';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const inventario = inventarioEnMemoria({ tipos: [tipo(1, { nombre: 'Doble' })] });
const cargas = importacionesEnMemoria(inventario);
const conRol = (rol: 'administrador' | 'recepcion' | 'ama-de-llaves') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_INVENTARIO, useValue: inventario.repositorio },
    { provide: REPOSITORIO_IMPORTACIONES, useValue: cargas.repositorio },
  ]);
  app = a.app;
  conRol('administrador');
});
afterAll(() => app.close());

const FILA = { numero: '101', tipo: 'Doble', piso: 'Piso 1' };
const pedir = (cuerpo: object) => a.con(a.api.post(RUTA), SEDE_1).send(cuerpo);
const ver = (id: string) => a.con(a.api.get(`${RUTA}/${id}`), SEDE_1);

describe('importaciones por HTTP', () => {
  it('sin ninguna, la última es null', async () => {
    const r = await ver('ultima').expect(200);
    expect(r.body).toEqual({ importacion: null });
  });

  it('marca cada celda por corregir con su mensaje, sin repetir lo que se escribió', async () => {
    const r = await pedir({
      importacionId: uuid(1),
      filas: [FILA, { numero: '<script>', tipo: 'Suite', piso: null }],
    }).expect(400);
    expect(r.body).toMatchObject({ codigo: 'importacion.filas_invalidas' });
    expect(Object.keys((r.body as { campos: object }).campos)).toEqual([
      'filas.1.numero',
      'filas.1.tipo',
    ]);
    expect(JSON.stringify(r.body)).not.toMatch(/script|Suite/);
    const forma = await pedir({ importacionId: uuid(1), filas: [] }).expect(400);
    expect(forma.body).toMatchObject({ codigo: 'solicitud.invalida' });
    const muchas = Array.from({ length: 501 }, (_, i) => ({ ...FILA, numero: String(i) }));
    await pedir({ importacionId: uuid(1), filas: muchas }).expect(400);
  });

  it('acepta, dice en qué va y no deja otra al mismo tiempo', async () => {
    const r = await pedir({ importacionId: uuid(2), filas: [FILA] }).expect(202);
    const esperada = {
      importacionId: uuid(2),
      estado: 'pendiente',
      cuantas: 1,
      creadas: null,
      demorada: false,
      fallos: [],
    };
    expect(r.body).toEqual(esperada);
    const vista = await ver(uuid(2)).expect(200);
    expect(vista.body).toEqual(esperada);
    expect(vista.headers['cache-control']).toContain('no-store');
    expect((await ver('ultima').expect(200)).body).toEqual({ importacion: esperada });
    const otra = await pedir({ importacionId: uuid(3), filas: [FILA] }).expect(409);
    expect(otra.body).toMatchObject({ codigo: 'importacion.en_curso' });
    await ver(uuid(3)).expect(404);
    await ver('no-es-uuid').expect(404);
  });

  it('recepción y limpieza no pueden subir ni ver', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves'] as const) {
      conRol(rol);
      await ver(uuid(2)).expect(403);
      await ver('ultima').expect(403);
    }
  });
});

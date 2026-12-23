import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { REPOSITORIO_ESTADOS } from '../../src/modulos/habitaciones/aplicacion/puertos/estados-del-dia';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { estadosEnMemoria } from '../unitarias/habitaciones/estados-en-memoria';
import { habitacion, piso, uuid } from '../unitarias/habitaciones/inventario-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** El tablero de limpieza sobre HTTP (#81), con la sede en memoria. */
const TABLERO = '/api/v1/habitaciones/estados';
const memoria = estadosEnMemoria(
  [habitacion(101, { pisoId: uuid(50) }), habitacion(102), habitacion(9, { estado: 'inactiva' })],
  [piso(50, 'Piso 1')],
);
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const conRol = (rol: RolSede) => {
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
};
const marcar = (cuerpo: object, id = uuid(101)) =>
  a.con(a.api.put(`/api/v1/habitaciones/${id}/estado`), SEDE_1).send(cuerpo);
const ver = () => a.con(a.api.get(TABLERO), SEDE_1);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_ESTADOS, useValue: memoria.repositorio },
  ]);
  app = a.app;
  conRol('ama-de-llaves');
});
afterAll(() => app.close());

describe('tablero de limpieza por HTTP', () => {
  it('trae lo justo; sin cambios responde 304 y tras uno, lo nuevo', async () => {
    const primera = await ver().expect(200);
    expect(primera.headers['cache-control']).toBe('private, no-cache');
    expect(primera.body).toEqual({
      pisos: [{ pisoId: uuid(50), nombre: 'Piso 1' }],
      habitaciones: [
        { habitacionId: uuid(101), numero: '101', pisoId: uuid(50), estado: 'sucia' },
        { habitacionId: uuid(102), numero: '102', pisoId: null, estado: 'sucia' },
      ],
    });
    const etiqueta = primera.headers.etag ?? '';
    await ver().set('If-None-Match', etiqueta).expect(304);
    await marcar({ estado: 'limpia', estadoVisto: 'sucia' }).expect(204);
    const otra = await ver().set('If-None-Match', etiqueta).expect(200);
    expect(otra.body).toMatchObject({ habitaciones: [{ estado: 'limpia' }, { estado: 'sucia' }] });
  });

  it('dice por qué no: choque, fuera del inventario, inexistente o cuerpo inválido', async () => {
    const choque = await marcar({ estado: 'inspeccionada', estadoVisto: 'sucia' }).expect(409);
    expect(choque.body).toMatchObject({ codigo: 'habitacion.estado_cambio' });
    const cambio = { estado: 'limpia', estadoVisto: 'sucia' };
    const inactiva = await marcar(cambio, uuid(9)).expect(409);
    expect(inactiva.body).toMatchObject({ codigo: 'habitacion.inactiva' });
    for (const id of [uuid(7), 'x']) await marcar(cambio, id).expect(404);
    for (const cuerpo of [
      {},
      { estado: 'limpia' },
      { estado: 'ocupada', estadoVisto: 'sucia' },
      { ...cambio, numero: '1' },
    ]) {
      await marcar(cuerpo).expect(400);
    }
  });

  it('recepción no inspecciona, mantenimiento no limpia y el contador ni la ve', async () => {
    conRol('recepcion');
    const r = await marcar({ estado: 'inspeccionada', estadoVisto: 'limpia' }).expect(403);
    expect(r.body).toMatchObject({ codigo: 'habitacion.estado_sin_permiso' });
    conRol('mantenimiento');
    await ver().expect(200);
    await marcar({ estado: 'limpia', estadoVisto: 'sucia' }, uuid(102)).expect(403);
    await marcar({ estado: 'fuera-de-servicio', estadoVisto: 'sucia' }, uuid(102)).expect(204);
    conRol('contador');
    await ver().expect(403);
    await marcar({ estado: 'sucia', estadoVisto: 'limpia' }).expect(403);
  });
});

import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPOSITORIO_INVENTARIO } from '../../src/modulos/habitaciones/aplicacion/puertos/inventario';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { inventarioEnMemoria, uuid } from '../unitarias/habitaciones/inventario-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas del inventario sobre HTTP (#65), con la sede en memoria. */
const RAIZ = '/api/v1';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const memoria = inventarioEnMemoria();
const conRol = (rol: 'administrador' | 'recepcion') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_INVENTARIO, useValue: memoria.repositorio },
  ]);
  app = a.app;
  conRol('administrador');
});
afterAll(() => app.close());

const DOBLE = {
  tipoId: uuid(1),
  nombre: 'Matrimonial',
  capacidad: 2,
  camas: { doble: 1 },
  amenidades: ['televisor'],
};
const LOTE = {
  tipoId: uuid(1),
  piso: { pisoId: uuid(50), nombre: 'Piso 1' },
  habitaciones: [
    { habitacionId: uuid(101), numero: '101' },
    { habitacionId: uuid(102), numero: '102' },
  ],
};
type Metodo = 'get' | 'post' | 'patch' | 'delete';
const pedir = (metodo: Metodo, ruta: string, cuerpo?: object) =>
  a.con(a.api[metodo](`${RAIZ}${ruta}`), SEDE_1).send(cuerpo);

describe('habitaciones por HTTP', () => {
  it('el administrador crea un tipo, agrega un piso y lo ve todo en orden', async () => {
    await pedir('post', '/tipos-habitacion', { ...DOBLE, tipoId: uuid(1).toUpperCase() }).expect(
      201,
    );
    const agregadas = await pedir('post', '/habitaciones', LOTE).expect(201);
    expect(agregadas.body).toMatchObject({
      habitaciones: [{ numero: '101', estado: 'activa', pisoId: uuid(50) }, { numero: '102' }],
    });
    await pedir('post', '/habitaciones', LOTE).expect(201);
    const r = await pedir('get', '/habitaciones').expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({ pisos: [{ nombre: 'Piso 1' }], tipos: [DOBLE] });
    expect((r.body as { habitaciones: unknown[] }).habitaciones).toHaveLength(2);
  });

  it('edita, desactiva, reactiva y elimina', async () => {
    const ruta = `/habitaciones/${uuid(102)}`;
    const editada = await pedir('patch', ruta, { numero: '103', pisoId: null }).expect(200);
    expect(editada.body).toMatchObject({ numero: '103', pisoId: null });
    await pedir('post', `${ruta}/desactivar`).expect(204);
    await pedir('post', `${ruta}/reactivar`).expect(204);
    await pedir('delete', ruta).expect(204);
    await pedir('delete', ruta).expect(404);
    await pedir('patch', `/pisos/${uuid(50)}`, { nombre: 'Primero' }).expect(200);
    await pedir('delete', `/pisos/${uuid(50)}`).expect(409);
    await pedir('patch', `/tipos-habitacion/${uuid(1)}`, { capacidad: 3 }).expect(200);
    await pedir('delete', `/tipos-habitacion/${uuid(1)}`).expect(409);
    await pedir('delete', `/habitaciones/${uuid(101)}`).expect(204);
    await pedir('delete', `/pisos/${uuid(50)}`).expect(204);
  });

  it('marca cada fila del lote que falla y el campo de cada formulario', async () => {
    const [una, dos] = LOTE.habitaciones;
    const lote = { ...LOTE, piso: null, habitaciones: [una, { ...dos, numero: '1/2' }] };
    const malo = await pedir('post', '/habitaciones', lote).expect(400);
    expect(malo.body).toMatchObject({
      codigo: 'habitacion.numero_invalido',
      campos: { 'habitaciones.1.numero': expect.any(String) as string },
    });
    const sinNombre = { ...LOTE, piso: { pisoId: uuid(50), nombre: ' ' } };
    const piso = await pedir('post', '/habitaciones', sinNombre).expect(400);
    expect(piso.body).toMatchObject({ campos: { 'piso.nombre': expect.any(String) as string } });
    const camas = await pedir('post', '/tipos-habitacion', {
      ...DOBLE,
      tipoId: uuid(2),
      camas: {},
    });
    expect(camas.status).toBe(400);
    expect(camas.body).toMatchObject({ campos: { camas: expect.any(String) as string } });
    const nombre = await pedir('post', '/tipos-habitacion', { ...DOBLE, tipoId: uuid(2) });
    expect(nombre.status).toBe(409);
    expect(nombre.body).toMatchObject({ campos: { nombre: expect.any(String) as string } });
  });

  it('cuerpos con claves de más, ids que no son uuid y clases de cama inventadas se rechazan', async () => {
    await pedir('post', '/habitaciones', { ...LOTE, sedeId: uuid(7) }).expect(400);
    await pedir('patch', `/habitaciones/${uuid(101)}`, { estado: 'inactiva' }).expect(400);
    const agua = { ...DOBLE, tipoId: uuid(3), nombre: 'Agua', camas: { agua: 1 } };
    await pedir('post', '/tipos-habitacion', agua).expect(400);
    for (const ruta of ['/habitaciones/x', '/pisos/x', '/tipos-habitacion/x']) {
      await pedir('delete', ruta).expect(404);
    }
  });

  it('recepción no las ve ni las cambia', async () => {
    conRol('recepcion');
    await pedir('get', '/habitaciones').expect(403);
    await pedir('post', '/habitaciones', LOTE).expect(403);
    await pedir('delete', `/tipos-habitacion/${uuid(1)}`).expect(403);
    conRol('administrador');
  });
});

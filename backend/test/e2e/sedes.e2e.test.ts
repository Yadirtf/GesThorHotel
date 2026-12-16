import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GestionarSedes } from '../../src/modulos/empresas/aplicacion/gestionar-sedes';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { sede, sedesEnMemoria } from '../unitarias/empresas/sedes-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de sedes sobre HTTP (#63), con dobles en memoria. */
const NUEVA = '33333333-3333-4333-8333-333333333333';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
let memoria: ReturnType<typeof sedesEnMemoria>;
const codigo = (r: { body: unknown }) => (r.body as { codigo?: string }).codigo;
const dueno = () =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }] as never,
  });

beforeAll(async () => {
  a = await armarAutorizacion([], (equipo) => {
    memoria = sedesEnMemoria(
      [sede(SEDE_1, { nombre: 'Centro', municipioCodigo: null })],
      [...equipo.miembros.values()],
    );
    return [{ provide: GestionarSedes, useValue: new GestionarSedes(memoria.repositorio) }];
  });
  app = a.app;
  dueno();
});
afterAll(() => app.close());

describe('sedes por HTTP', () => {
  it('el dueño lista, crea (idempotente), edita, desactiva y reactiva', async () => {
    const lista = await a.con(a.api.get('/api/v1/sedes'), SEDE_1).expect(200);
    expect(lista.headers['cache-control']).toContain('no-store');
    expect(lista.body).toEqual({
      sedes: [{ sedeId: SEDE_1, nombre: 'Centro', municipio: null, rnt: null, estado: 'activa' }],
    });
    const cuerpo = { sedeId: NUEVA.toUpperCase(), nombre: 'Playa', municipioCodigo: '47001' };
    const r = await a.con(a.api.post('/api/v1/sedes'), SEDE_1).send(cuerpo).expect(201);
    expect(r.body).toMatchObject({
      sedeId: NUEVA,
      municipio: { codigo: '47001', nombre: 'Santa Marta, Magdalena' },
    });
    await a.con(a.api.post('/api/v1/sedes'), SEDE_1).send(cuerpo).expect(201);
    const editada = await a
      .con(a.api.patch(`/api/v1/sedes/${NUEVA}`), SEDE_1)
      .send({ rnt: '4567' })
      .expect(200);
    expect(editada.body).toMatchObject({ rnt: '4567' });
    await a.con(a.api.post(`/api/v1/sedes/${NUEVA}/desactivar`), SEDE_1).expect(204);
    const ultima = await a
      .con(a.api.post(`/api/v1/sedes/${SEDE_1}/desactivar`), SEDE_1)
      .expect(409);
    expect(codigo(ultima)).toBe('sede.ultima_activa');
    await a.con(a.api.post(`/api/v1/sedes/${NUEVA}/reactivar`), SEDE_1).expect(204);
  });

  it('marca el campo del error; ids que no son uuid y cuerpos con campos de más se rechazan', async () => {
    const malo = await a
      .con(a.api.post('/api/v1/sedes'), SEDE_1)
      .send({
        sedeId: '44444444-4444-4444-8444-444444444444',
        nombre: 'centro',
        municipioCodigo: '47001',
      })
      .expect(409);
    expect(malo.body).toMatchObject({
      codigo: 'sede.nombre_repetido',
      campos: { nombre: 'Ya tienes una sede con ese nombre. Usa otro para distinguirlas' },
    });
    await a
      .con(a.api.post('/api/v1/sedes'), SEDE_1)
      .send({ sedeId: NUEVA, nombre: 'X', municipioCodigo: '47001', nit: '1' })
      .expect(400);
    await a.con(a.api.patch('/api/v1/sedes/no-es-uuid'), SEDE_1).send({}).expect(404);
    await a.con(a.api.post('/api/v1/sedes/no-es-uuid/reactivar'), SEDE_1).expect(404);
    const otra = await a
      .con(a.api.patch('/api/v1/sedes/55555555-5555-4555-8555-555555555555'), SEDE_1)
      .send({ nombre: 'Nueva' })
      .expect(404);
    expect(codigo(otra)).toBe('sede.no_encontrada');
  });

  it('un administrador no gestiona sedes: 403 antes de llegar al caso de uso', async () => {
    a.darAccesos({
      miembroId: MIEMBRO,
      esDueno: false,
      sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'administrador' }],
    });
    await a.con(a.api.get('/api/v1/sedes'), SEDE_1).expect(403);
    await a
      .con(a.api.post('/api/v1/sedes'), SEDE_1)
      .send({ sedeId: NUEVA, nombre: 'Playa', municipioCodigo: '47001' })
      .expect(403);
    dueno();
  });
});

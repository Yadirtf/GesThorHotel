import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { REPOSITORIO_POLITICAS } from '../../src/modulos/reservas/aplicacion/puertos/politicas';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { politicasEnMemoria } from '../unitarias/reservas/politicas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Políticas de la sede sobre HTTP (#70), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const { repositorio, versiones, eventos } = politicasEnMemoria();
const RUTA = '/api/v1/politicas';
const conRol = (
  rol: 'administrador' | 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador',
) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const leer = () => a.con(a.api.get(RUTA), SEDE_1);
const guardar = (cuerpo: object) => a.con(a.api.put(RUTA), SEDE_1).send(cuerpo);
const DEFECTO = {
  horaEntrada: '15:00',
  horaSalida: '12:00',
  diasCancelacionGratis: null,
  recibeNinos: true,
  recibeMascotas: false,
  version: 0,
};

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_POLITICAS, useValue: repositorio },
  ]);
  app = a.app;
});
beforeEach(() => {
  versiones.length = 0;
  eventos.length = 0;
});
afterAll(() => app.close());

describe('políticas por HTTP', () => {
  it('recepción las lee y no las cambia; los demás roles, ninguna de las dos', async () => {
    conRol('recepcion');
    const r = await leer().expect(200);
    expect(r.body).toEqual(DEFECTO);
    expect(r.headers['cache-control']).toContain('no-store');
    await guardar(DEFECTO).expect(403);
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await leer().expect(403);
      await guardar(DEFECTO).expect(403);
    }
    await a.api.get(RUTA).expect(401);
    expect(versiones).toEqual([]);
  });

  it('el administrador las guarda y queda el antes y el después', async () => {
    conRol('administrador');
    const r = await guardar({ ...DEFECTO, diasCancelacionGratis: 1 }).expect(200);
    expect(r.body).toEqual({ ...DEFECTO, diasCancelacionGratis: 1, version: 1 });
    expect((await leer()).body).toEqual(r.body);
    expect(eventos).toMatchObject([
      {
        tipo: 'reservas.politicas-definidas',
        carga: { anterior: { numero: 0 }, nueva: { numero: 1, diasCancelacionGratis: 1 } },
      },
    ]);
    // El reintento no deja otra versión.
    await guardar({ ...DEFECTO, diasCancelacionGratis: 1 }).expect(200);
    expect([versiones.length, eventos.length]).toEqual([1, 1]);
    const choque = await guardar({ ...DEFECTO, recibeMascotas: true }).expect(409);
    expect(choque.body).toMatchObject({ codigo: 'politicas.version_vieja' });
  });

  it('marca el campo que falla y no acepta nada raro', async () => {
    conRol('administrador');
    const horas = await guardar({ ...DEFECTO, horaEntrada: '10:00' }).expect(400);
    expect(horas.body).toMatchObject({
      codigo: 'politicas.horas_invalidas',
      campos: { horaSalida: expect.any(String) as string },
    });
    for (const mala of [
      { horaEntrada: '24:00' },
      { horaEntrada: '15:30' },
      { horaEntrada: '3:00' },
      { horaEntrada: '15:00\n' },
      { horaSalida: null },
      { diasCancelacionGratis: 2 },
      { diasCancelacionGratis: '1' },
      { diasCancelacionGratis: undefined },
      { recibeNinos: 'false' },
      { recibeMascotas: null },
      { version: -1 },
      { version: 1.5 },
      { version: 2 ** 31 },
      { sedeId: SEDE_1 },
    ]) {
      await guardar({ ...DEFECTO, ...mala }).expect(400);
    }
    expect(versiones).toEqual([]);
  });
});

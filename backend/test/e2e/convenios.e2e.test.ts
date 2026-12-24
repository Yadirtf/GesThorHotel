import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COMPANIAS_BREVES } from '../../src/modulos/companias';
import { REPOSITORIO_TARIFAS } from '../../src/modulos/tarifas/aplicacion/puertos/tarifario';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { plan, tarifasEnMemoria, uuid } from '../unitarias/tarifas/tarifas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** La tarifa de convenio de una empresa por HTTP (#92), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const [ANDINOS, AJENA] = [uuid(1), uuid(2)];
const CORPORATIVA = plan(11, { nombre: 'Corporativa', convenio: true });
const memoria = tarifasEnMemoria({ planes: [plan(10), CORPORATIVA] });
const companias = {
  leer: (_: unknown, id: string) => Promise.resolve(id === ANDINOS ? { archivada: false } : null),
};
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
    { provide: COMPANIAS_BREVES, useValue: companias },
  ]);
  app = a.app;
  conRol('administrador');
});
afterAll(() => app.close());

const pedir = (metodo: 'get' | 'put', id: string, cuerpo?: object) =>
  a.con(a.api[metodo](`/api/v1/convenios/${id}`), SEDE_1).send(cuerpo);
const codigo = (r: { body: unknown }) => (r.body as { codigo: string }).codigo;

describe('convenios por HTTP', () => {
  it('se pone, se ve y se quita', async () => {
    await pedir('get', ANDINOS).expect(200, { plan: null });
    const puesto = await pedir('put', ANDINOS, { planId: CORPORATIVA.planId }).expect(200);
    expect(puesto.body).toMatchObject({ plan: { nombre: 'Corporativa', convenio: true } });
    await pedir('get', ANDINOS).expect(200, puesto.body as object);
    await pedir('put', ANDINOS, { planId: null }).expect(200, { plan: null });
  });

  it('dice qué falla, sin aceptar campos de más ni ids que no son', async () => {
    const publico = await pedir('put', ANDINOS, { planId: uuid(10) }).expect(409);
    expect(codigo(publico)).toBe('convenio.plan_no_disponible');
    const ajena = await pedir('put', AJENA, { planId: null }).expect(404);
    expect(codigo(ajena)).toBe('convenio.compania_no_disponible');
    await pedir('get', AJENA).expect(404);
    await pedir('get', 'no-es-uuid').expect(404);
    await pedir('put', ANDINOS, {}).expect(400);
    await pedir('put', ANDINOS, { planId: null, sedeId: uuid(9) }).expect(400);
  });

  it('solo quien define precios', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await pedir('get', ANDINOS).expect(403);
      await pedir('put', ANDINOS, { planId: null }).expect(403);
    }
    conRol('administrador');
  });
});

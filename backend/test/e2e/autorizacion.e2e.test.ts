import { Controller, Get, type INestApplication } from '@nestjs/common';
import { ConSesion } from '../../src/compartido/presentacion/seguridad/con-sesion.decorador';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEDE_1, SEDE_2 } from '../unitarias/empresas/equipo-en-memoria';
import { armarAutorizacion, MIEMBRO, ROSA } from './apoyo-autorizacion';

/** Una ruta con sesión que olvidó pedir un permiso: cerrada aunque el token sea válido. */
@Controller({ path: 'sin-permiso', version: '1' })
class SinPermiso {
  @ConSesion()
  @Get()
  datos(): { secreto: string } {
    return { secreto: 'no debería verse' };
  }
}

/** Matriz de autorización por rol y sede sobre HTTP (#61, ADR-0013). */
type Armado = Awaited<ReturnType<typeof armarAutorizacion>>;
let a: Armado;
let app: INestApplication;
beforeAll(async () => {
  a = await armarAutorizacion([SinPermiso]);
  app = a.app;
});
afterAll(() => app.close());

const centro = { sedeId: SEDE_1, nombre: 'Centro' };
const playa = { sedeId: SEDE_2, nombre: 'Playa' };
const conRoles = (...sedes: { sedeId: string; nombre: string; rol: string }[]) =>
  a.darAccesos({ miembroId: MIEMBRO, esDueno: false, sedes: sedes as never });
const codigo = (r: { body: unknown }) => (r.body as { codigo?: string }).codigo;

describe('autorización por rol y sede', () => {
  it('una ruta con sesión que no pidió permiso responde 403 aunque sea el dueño', async () => {
    a.darAccesos({ miembroId: MIEMBRO, esDueno: true, sedes: [{ ...centro, rol: 'dueno' }] });
    const r = await a.con(a.api.get('/api/v1/sin-permiso'), SEDE_1).expect(403);
    expect(codigo(r)).toBe('acceso.sin_politica');
    expect(JSON.stringify(r.body)).not.toContain('secreto');
  });

  it('sin token: 401, antes de mirar permisos', async () => {
    await a.api.get('/api/v1/equipo').expect(401);
  });

  it('cada rol de sede contra el equipo: solo el administrador y el dueño entran', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento', 'contador']) {
      conRoles({ ...centro, rol });
      const r = await a.con(a.api.get('/api/v1/equipo'), SEDE_1).expect(403);
      expect(codigo(r)).toBe('acceso.denegado');
    }
    conRoles({ ...centro, rol: 'administrador' });
    await a.con(a.api.get('/api/v1/equipo'), SEDE_1).expect(200);
    a.darAccesos({ miembroId: MIEMBRO, esDueno: true, sedes: [{ ...centro, rol: 'dueno' }] });
    await a.con(a.api.get('/api/v1/equipo'), SEDE_1).expect(200);
  });

  it('el rol vale en su sede: administrador en Centro, recepción en Playa', async () => {
    conRoles({ ...centro, rol: 'administrador' }, { ...playa, rol: 'recepcion' });
    await a.con(a.api.get('/api/v1/equipo'), SEDE_1).expect(200);
    await a.con(a.api.get('/api/v1/equipo'), SEDE_2).expect(403);
    const sinElegir = await a.con(a.api.get('/api/v1/equipo')).expect(409);
    expect(codigo(sinElegir)).toBe('sede.elegir');
  });

  it('sede ajena, inventada o mal escrita: el mismo 403', async () => {
    conRoles({ ...centro, rol: 'administrador' });
    for (const sede of ['33333333-3333-4333-8333-333333333333', 'no-es-uuid', "' OR 1=1"]) {
      const r = await a.con(a.api.get('/api/v1/equipo'), sede).expect(403);
      expect(codigo(r)).toBe('acceso.denegado');
    }
  });

  it('quitar el rol vale en la siguiente petición, con el mismo token', async () => {
    conRoles({ ...centro, rol: 'administrador' });
    await a.con(a.api.get('/api/v1/equipo'), SEDE_1).expect(200);
    a.darAccesos(null);
    await a.con(a.api.get('/api/v1/equipo'), SEDE_1).expect(403);
  });

  it('mi acceso solo necesita la sesión y lista sedes, rol y permisos', async () => {
    conRoles({ ...centro, rol: 'administrador' }, { ...playa, rol: 'recepcion' });
    const r = await a.con(a.api.get('/api/v1/mi-acceso')).expect(200);
    expect(r.body).toEqual({
      miembroId: MIEMBRO,
      esDueno: false,
      sedes: [
        {
          ...centro,
          rol: 'administrador',
          permisos: [
            'equipo.ver',
            'equipo.gestionar',
            'dispositivos.gestionar',
            'habitaciones.gestionar',
            'estados.gestionar',
            'estados.limpiar',
            'estados.inspeccionar',
            'limpieza.asignar',
            'tarifas.gestionar',
            'reservas.gestionar',
            'reservas.deshacer_llegada',
            'folios.gestionar',
            'folios.anular_pagos',
            'caja.supervisar',
            'politicas.gestionar',
            'huespedes.gestionar',
            'companias.gestionar',
            'companias.ver',
            'cartera.ver',
            'cartera.cobrar',
            'informes.ver',
          ],
          modulos: [],
        },
        {
          ...playa,
          rol: 'recepcion',
          permisos: [
            'estados.gestionar',
            'estados.limpiar',
            'reservas.gestionar',
            'folios.gestionar',
            'huespedes.gestionar',
            'companias.ver',
          ],
          modulos: [],
        },
      ],
    });
    expect(r.headers['cache-control']).toContain('no-store');
  });

  it('campos de más, ids que no son uuid y roles inventados no pasan', async () => {
    conRoles({ ...centro, rol: 'administrador' });
    const put = (miembro: string, cuerpo: unknown) =>
      a.con(a.api.put(`/api/v1/equipo/${miembro}/roles`), SEDE_1).send(cuerpo as object);
    await put(ROSA, { roles: [], esDueno: true }).expect(400);
    await put(ROSA, { roles: [{ sedeId: SEDE_1, rol: 'dueno' }] }).expect(400);
    await put('no-es-uuid', { roles: [] }).expect(404);
    await put(ROSA, { roles: [{ sedeId: SEDE_1, rol: 'ama-de-llaves' }] }).expect(200);
    const admin = await put(ROSA, { roles: [{ sedeId: SEDE_1, rol: 'administrador' }] }).expect(
      403,
    );
    expect(codigo(admin)).toBe('equipo.rol_no_permitido');
    expect(a.equipo.miembros.get(ROSA)?.roles).toEqual([{ sedeId: SEDE_1, rol: 'ama-de-llaves' }]);
  });

  it('cambiar a alguien del equipo con un id que no lo es: 404, sin detalle', async () => {
    a.darAccesos({
      miembroId: MIEMBRO,
      esDueno: true,
      sedes: [{ ...centro, rol: 'administrador' }],
    });
    const de = '/api/v1/equipo/no-es-uuid';
    for (const pedido of [
      a.api.post(`${de}/desactivar`),
      a.api.post(`${de}/reactivar`),
      a.api.put(`${de}/dueno`).send({ esDueno: true }),
    ]) {
      const r = await a.con(pedido, SEDE_1).expect(404);
      expect(JSON.stringify(r.body)).not.toContain('no-es-uuid');
    }
  });
});

import type { INestApplication } from '@nestjs/common';
import type { Test } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GestionarInvitaciones } from '../../src/modulos/empresas/aplicacion/gestionar-invitaciones';
import { AceptarInvitacion } from '../../src/modulos/identidad/aplicacion/aceptar-invitacion';
import { erroresSesion } from '../../src/modulos/identidad/aplicacion/errores-sesion';
import { fallo } from '@gesthor/dominio';
import { SEDE_1, SEDE_2 } from '../unitarias/empresas/equipo-en-memoria';
import { invitacionesEnMemoria } from '../unitarias/empresas/invitaciones-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de invitaciones sobre HTTP (#61 parte B), con dobles en memoria. */
const TOKEN = 't'.repeat(43);
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
let resultado: 'aceptada' | 'invalida' | 'ya_miembro' | 'sin_verificar' = 'aceptada';
const vista = {
  empresa: 'Hotel Las Brisas',
  nombre: 'Rosa',
  usuario: 'rosa.centro',
  venceEn: new Date('2026-12-19T12:00:00Z'),
  roles: [{ sede: 'Centro', rol: 'recepcion' }],
};
beforeAll(async () => {
  let n = 0;
  a = await armarAutorizacion([], (equipo) => {
    const memoria = invitacionesEnMemoria(() => [...equipo.miembros.values()]);
    const tokens = { nuevo: () => ({ token: `tok-${++n}`, hash: new Uint8Array([n]) }) };
    const aceptar = new AceptarInvitacion(
      {
        ver: (t) => Promise.resolve(t === TOKEN ? vista : null),
        aceptar: () =>
          Promise.resolve(
            resultado === 'aceptada' ? { resultado, usuario: 'rosa.centro' } : { resultado },
          ),
      },
      { hashear: (c) => Promise.resolve(`h:${c}`) },
      { ejecutar: () => Promise.resolve(fallo(erroresSesion.credencialesInvalidas())) },
      () => 'cuenta-nueva',
    );
    const gestionar = new GestionarInvitaciones(
      memoria.repositorio,
      tokens,
      () => `aaaaaaaa-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    );
    return [
      { provide: GestionarInvitaciones, useValue: gestionar },
      { provide: AceptarInvitacion, useValue: aceptar },
    ];
  });
  app = a.app;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }] as never,
  });
});
afterAll(() => app.close());

const deLaApp = (r: Test) => r.set('Origin', 'http://localhost:5173').set('X-Gesthor-Csrf', '1');
const codigo = (r: { body: unknown }) => (r.body as { codigo?: string }).codigo;

describe('invitaciones por HTTP', () => {
  it('invitar devuelve el enlace sin caché; la lista no trae el token', async () => {
    const r = await a
      .con(a.api.post('/api/v1/equipo/invitaciones'), SEDE_1)
      .send({ nombre: 'Rosa Pérez', roles: [{ sedeId: SEDE_1, rol: 'recepcion' }] })
      .expect(201);
    expect(r.headers['cache-control']).toContain('no-store');
    const enlace = r.body as { usuario: string; token: string; invitacionId: string };
    expect(enlace.usuario).toBe('rosa.lasbrisas');
    expect(enlace.token).toMatch(/^tok-/);
    const lista = await a.con(a.api.get('/api/v1/equipo/invitaciones'), SEDE_1).expect(200);
    expect((lista.body as { invitaciones: unknown[] }).invitaciones).toHaveLength(1);
    expect(JSON.stringify(lista.body)).not.toContain(enlace.token);
    const id = enlace.invitacionId;
    const otro = await a
      .con(a.api.post(`/api/v1/equipo/invitaciones/${id}/reenviar`), SEDE_1)
      .expect(200);
    expect((otro.body as { token: string }).token).not.toBe(enlace.token);
    await a.con(a.api.post(`/api/v1/equipo/invitaciones/${id}/anular`), SEDE_1).expect(204);
    const de = await a
      .con(a.api.post(`/api/v1/equipo/invitaciones/${id}/anular`), SEDE_1)
      .expect(409);
    expect(codigo(de)).toBe('invitaciones.no_pendiente');
    await a.con(a.api.post('/api/v1/equipo/invitaciones/no-es-uuid/anular'), SEDE_1).expect(404);
  });

  it('sin sede en el cuerpo, con campos de más o sin roles: 400', async () => {
    const invitar = (cuerpo: object) =>
      a.con(a.api.post('/api/v1/equipo/invitaciones'), SEDE_1).send(cuerpo);
    await invitar({ nombre: 'Rosa', roles: [] }).expect(400);
    await invitar({ nombre: 'Rosa\u0000', roles: [{ sedeId: SEDE_1, rol: 'recepcion' }] }).expect(
      400,
    );
    await invitar({
      nombre: 'Rosa',
      roles: [{ sedeId: SEDE_2, rol: 'recepcion' }],
      usuario: 'x',
    }).expect(400);
  });

  it('consultar y aceptar: solo desde la app, mismo 410 para todo enlace que no sirve', async () => {
    await a.api.post('/api/v1/invitaciones/consultar').send({ token: TOKEN }).expect(403);
    const vistaOk = await deLaApp(a.api.post('/api/v1/invitaciones/consultar'))
      .send({ token: TOKEN })
      .expect(200);
    expect(vistaOk.body).toMatchObject({ empresa: 'Hotel Las Brisas', usuario: 'rosa.centro' });
    const malo = await deLaApp(a.api.post('/api/v1/invitaciones/consultar'))
      .send({ token: 'x' })
      .expect(410);
    expect(codigo(malo)).toBe('invitacion.invalida');
    const aceptar = (cuerpo: object) =>
      deLaApp(a.api.post('/api/v1/invitaciones/aceptar')).send(cuerpo);
    const nueva = {
      tipo: 'nueva',
      token: TOKEN,
      nombre: 'Rosa Pérez',
      contrasena: 'una frase segura',
    };
    expect((await aceptar(nueva).expect(201)).body).toEqual({ usuario: 'rosa.centro' });
    await aceptar({ ...nueva, contrasena: 'corta' }).expect(422);
    const existente = {
      tipo: 'existente',
      token: TOKEN,
      identificador: 'ana@hotel.co',
      contrasena: 'otra cosa',
    };
    expect(codigo(await aceptar(existente).expect(401))).toBe('sesion.credenciales_invalidas');
    resultado = 'ya_miembro';
    expect(codigo(await aceptar(nueva).expect(409))).toBe('invitacion.ya_miembro');
    resultado = 'sin_verificar';
    expect(codigo(await aceptar(nueva).expect(403))).toBe('invitacion.sin_verificar');
    resultado = 'invalida';
    await aceptar(nueva).expect(410);
  });
});

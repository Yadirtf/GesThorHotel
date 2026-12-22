import type { INestApplication } from '@nestjs/common';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { REPOSITORIO_ESTADIAS } from '../../src/modulos/reservas/aplicacion/puertos/estadias';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { estadiasEnMemoria, uuid } from '../unitarias/reservas/estadias-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** GET /disponibilidad sobre HTTP (#73), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const [entrada, salida] = [sumarDias(hoy, 10), sumarDias(hoy, 12)];
const RUTA = '/api/v1/disponibilidad';
type Rol = 'administrador' | 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador';
const conRol = (rol: Rol) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const pedir = (consulta: string) => a.con(a.api.get(`${RUTA}?${consulta}`), SEDE_1);

beforeAll(async () => {
  const { repositorio } = estadiasEnMemoria([
    { tipoId: uuid(1), nombre: 'Doble', habitaciones: [uuid(101), uuid(102)] },
  ]);
  a = await armarAutorizacion([], () => [{ provide: REPOSITORIO_ESTADIAS, useValue: repositorio }]);
  app = a.app;
});
afterAll(() => app.close());

describe('disponibilidad por HTTP', () => {
  it('administrador y recepción la ven; los demás roles y quien no entró, no', async () => {
    for (const rol of ['administrador', 'recepcion'] as const) {
      conRol(rol);
      const r = await pedir(`entrada=${entrada}&salida=${salida}`).expect(200);
      expect(r.body).toEqual({ tipos: [{ tipoId: uuid(1), nombre: 'Doble', libres: 2 }] });
      expect(r.headers['cache-control']).toContain('no-store');
    }
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await pedir(`entrada=${entrada}&salida=${salida}`).expect(403);
    }
    await a.api.get(`${RUTA}?entrada=${entrada}&salida=${salida}`).expect(401);
  });

  it('marca la fecha que falla', async () => {
    conRol('recepcion');
    const texto = expect.any(String) as string;
    const casos = [
      [salida, entrada, 'disponibilidad.fechas_invalidas', { entrada: texto, salida: texto }],
      [sumarDias(hoy, -3), entrada, 'disponibilidad.entrada_pasada', { entrada: texto }],
      [sumarDias(hoy, 800), sumarDias(hoy, 801), 'disponibilidad.muy_lejana', { entrada: texto }],
    ] as const;
    for (const [desde, hasta, codigo, campos] of casos) {
      const r = await pedir(`entrada=${desde}&salida=${hasta}`).expect(400);
      expect(r.body).toMatchObject({ codigo, campos });
    }
  });

  it('parámetros que faltan, sobran, se repiten o son raros: 400', async () => {
    conRol('recepcion');
    const buena = `entrada=${entrada}&salida=${salida}`;
    for (const mala of [
      '',
      `entrada=${entrada}`,
      `${buena}&sedeId=${uuid(5)}`,
      `${buena}&entrada=${entrada}`,
      `entrada[a]=1&salida=${salida}`,
      `entrada=${'9'.repeat(500)}&salida=${salida}`,
    ]) {
      const r = await pedir(mala).expect(400);
      expect(JSON.stringify(r.body)).not.toContain('99999');
    }
  });

  it('todavía no hay forma de ocupar una habitación desde fuera', async () => {
    conRol('administrador');
    for (const metodo of ['post', 'put', 'patch', 'delete'] as const) {
      await a.con(a.api[metodo](RUTA), SEDE_1).send({}).expect(404);
    }
  });
});

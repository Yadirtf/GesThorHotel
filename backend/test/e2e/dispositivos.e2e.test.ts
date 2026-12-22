import type { INestApplication } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { GestionarDispositivos } from '../../src/modulos/identidad/aplicacion/gestionar-dispositivos';
import type { RepositorioDispositivos } from '../../src/modulos/identidad/aplicacion/puertos/dispositivos';
import type { DispositivoInscrito } from '../../src/modulos/identidad/dominio/dispositivo-inscrito';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { secretosDePrueba } from '../unitarias/identidad/sesiones-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

const RUTA = '/api/v1/dispositivos';
const ID = 'dddddddd-0000-4000-8000-000000000001';
const venceEn = new Date('2027-03-22T12:00:00.000Z');
const deLaApp = { Origin: 'http://localhost:5173', 'X-Gesthor-Csrf': '1' };

describe('dispositivos compartidos por HTTP (e2e, #203)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  const abrir = async (rol: 'administrador' | 'recepcion') => {
    const guardados = new Map<string, DispositivoInscrito>();
    const repositorio: RepositorioDispositivos = {
      inscribir: (_ctx, { nombre, token }) => {
        if ([...guardados.values()].some((d) => d.nombre === nombre)) {
          return Promise.resolve({ resultado: 'nombre-repetido' });
        }
        guardados.set(token, { id: ID, nombre, creadoEn: venceEn, venceEn, esEste: false });
        return Promise.resolve({ resultado: 'ok', id: ID, venceEn });
      },
      deSede: (_ctx, actual) =>
        Promise.resolve([...guardados].map(([token, d]) => ({ ...d, esEste: token === actual }))),
      revocar: (_ctx, id) => Promise.resolve(id === ID),
    };
    const armado = await armarAutorizacion([], () => [
      {
        provide: GestionarDispositivos,
        useValue: new GestionarDispositivos(repositorio, secretosDePrueba),
      },
    ]);
    app = armado.app;
    armado.darAccesos({
      miembroId: MIEMBRO,
      esDueno: false,
      sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
    });
    return armado;
  };

  it('marcar pone una cookie __Host- blindada que vence con el dispositivo y nunca va en el cuerpo', async () => {
    const { api, con } = await abrir('administrador');
    const r = await con(api.post(RUTA)).set(deLaApp).send({ nombre: 'Recepción' }).expect(201);
    expect(r.body).toEqual({ id: ID, venceEn: venceEn.toISOString() });
    expect(r.headers['cache-control']).toMatch(/no-store/);
    const cookie = String(r.headers['set-cookie']);
    const token = /^__Host-gesthor_dispositivo=([\w-]{43});/.exec(cookie)?.[1] ?? '';
    for (const marca of [/HttpOnly/, /Secure/, /SameSite=Strict/, /Path=\//, /Expires=.*2027/]) {
      expect(cookie).toMatch(marca);
    }
    expect(cookie).not.toMatch(/Domain=/i);
    const lista = await con(api.get(RUTA))
      .set('Cookie', `__Host-gesthor_dispositivo=${token}`)
      .expect(200);
    expect(lista.body).toMatchObject({ dispositivos: [{ nombre: 'Recepción', esEste: true }] });
    expect(JSON.stringify(lista.body)).not.toContain(token);
    const repetido = await con(api.post(RUTA))
      .set(deLaApp)
      .send({ nombre: 'Recepción' })
      .expect(409);
    expect(repetido.body).toMatchObject({
      codigo: 'dispositivo.nombre_repetido',
      campos: {
        nombre:
          'Ya hay un dispositivo con ese nombre en esta sede. Escribe otro, por ejemplo «Recepción 2»',
      },
    });
  });

  it('sin el origen de la app no marca nada; un nombre vacío dice qué campo es', async () => {
    const { api, con } = await abrir('administrador');
    const ajeno = await con(api.post(RUTA))
      .set({ ...deLaApp, Origin: 'https://malo.example' })
      .send({ nombre: 'Recepción' })
      .expect(403);
    expect(ajeno.headers['set-cookie']).toBeUndefined();
    const vacio = await con(api.post(RUTA)).set(deLaApp).send({ nombre: ' ' }).expect(400);
    expect(vacio.body).toMatchObject({ codigo: 'dispositivo.nombre_invalido' });
  });

  it('quitar: 204, y 404 para uno ajeno o un id que no es uuid', async () => {
    const { api, con } = await abrir('administrador');
    await con(api.post(`${RUTA}/${ID}/revocar`)).expect(204);
    await con(api.post(`${RUTA}/${ID.replace('1', '2')}/revocar`)).expect(404);
    await con(api.post(`${RUTA}/no-es-uuid/revocar`)).expect(404);
  });

  it('recepción no los ve, no marca y no quita', async () => {
    const { api, con } = await abrir('recepcion');
    await con(api.get(RUTA)).expect(403);
    await con(api.post(RUTA)).set(deLaApp).send({ nombre: 'Recepción' }).expect(403);
    await con(api.post(`${RUTA}/${ID}/revocar`)).expect(403);
  });
});

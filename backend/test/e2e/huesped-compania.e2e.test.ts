import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COMPANIAS_BREVES } from '../../src/modulos/companias';
import { DATOS_LEGALES_EMPRESA } from '../../src/modulos/empresas';
import { REPOSITORIO_HUESPEDES } from '../../src/modulos/huespedes/aplicacion/puertos/huespedes';
import { uuid } from '../unitarias/companias/companias-en-memoria';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { CONTACTO, huespedesEnMemoria, pedido } from '../unitarias/huespedes/huespedes-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Por cuál empresa viene un huésped, sobre HTTP (#92). */
const ANDINOS = {
  companiaId: uuid(1),
  nit: '900373913-4',
  razonSocial: 'Transportes Andinos',
  archivada: false,
};
const h = pedido();
const RUTA = `/api/v1/huespedes/${h.huespedId}/compania`;
const OPCIONES = '/api/v1/companias/opciones';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const conRol = (rol: 'dueno' | 'recepcion' | 'ama-de-llaves') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: rol === 'dueno',
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const poner = (cuerpo: object, ruta = RUTA) => a.con(a.api.put(ruta), SEDE_1).send(cuerpo);
const opciones = (cuerpo: object) => a.con(a.api.post(OPCIONES), SEDE_1).send(cuerpo);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_HUESPEDES, useValue: huespedesEnMemoria().repositorio },
    {
      provide: DATOS_LEGALES_EMPRESA,
      useValue: { leer: () => Promise.resolve({ razonSocial: 'Hotel Sol', nit: '900373913' }) },
    },
    {
      provide: COMPANIAS_BREVES,
      useValue: {
        leer: (_: unknown, id: string) =>
          Promise.resolve(id === ANDINOS.companiaId ? ANDINOS : null),
        activas: () => Promise.resolve([{ ...ANDINOS, correo: 'pagos@andinos.com' }]),
      },
    },
  ]);
  app = a.app;
  conRol('dueno');
  await a.con(a.api.put('/api/v1/autorizacion-datos/contacto'), SEDE_1).send(CONTACTO).expect(200);
  conRol('recepcion');
  const creada = await a.con(a.api.post('/api/v1/huespedes'), SEDE_1).send(h).expect(201);
  expect(creada.body).toMatchObject({ compania: null, autorizacion: { cubreCompania: true } });
});
afterAll(() => app.close());

describe('la empresa del huésped por HTTP', () => {
  it('recepción elige entre las activas viendo solo el nombre y el NIT', async () => {
    const r = await opciones({ texto: '' }).expect(200);
    const { companiaId, nit, razonSocial } = ANDINOS;
    expect(r.body).toEqual({ companias: [{ companiaId, nit, razonSocial }], hayMas: false });
    expect(r.headers['cache-control']).toBe('no-store');
    await opciones({ texto: '', archivadas: true }).expect(400);
  });

  it('la asocia, la ve en la ficha y la quita', async () => {
    const puesta = await poner({ companiaId: ANDINOS.companiaId, version: 1 }).expect(200);
    expect(puesta.body).toMatchObject({ compania: ANDINOS, version: 2 });
    const ficha = await a.con(a.api.get(`/api/v1/huespedes/${h.huespedId}`), SEDE_1).expect(200);
    expect(ficha.body).toMatchObject({ compania: ANDINOS });
    const quitada = await poner({ companiaId: null, version: 2 }).expect(200);
    expect(quitada.body).toMatchObject({ compania: null, version: 3 });
  });

  it('dice qué falló', async () => {
    const ajena = await poner({ companiaId: uuid(2), version: 3 }).expect(404);
    expect(ajena.body).toMatchObject({ codigo: 'huesped.compania_no_encontrada' });
    const vieja = await poner({ companiaId: ANDINOS.companiaId, version: 1 }).expect(409);
    expect(vieja.body).toMatchObject({ codigo: 'huesped.version_vieja' });
    await poner({ companiaId: null, version: 1 }, '/api/v1/huespedes/x/compania').expect(404);
    await poner({ version: 3 }).expect(400);
    await poner({ companiaId: null, version: 3, huespedId: uuid(3) }).expect(400);
  });

  it('quien no atiende huéspedes no la ve ni la cambia', async () => {
    conRol('ama-de-llaves');
    await opciones({ texto: '' }).expect(403);
    await poner({ companiaId: null, version: 3 }).expect(403);
    conRol('recepcion');
  });
});

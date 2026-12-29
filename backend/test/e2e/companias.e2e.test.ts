import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPOSITORIO_COMPANIAS } from '../../src/modulos/companias/aplicacion/puertos/companias';
import { companiasEnMemoria, pedida, uuid } from '../unitarias/companias/companias-en-memoria';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de empresas y agencias sobre HTTP (#92), con el hotel en memoria. */
const RAIZ = '/api/v1/companias';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const memoria = companiasEnMemoria();
const conRol = (rol: 'dueno' | 'administrador' | 'recepcion') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: rol === 'dueno',
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_COMPANIAS, useValue: memoria.repositorio },
  ]);
  app = a.app;
  conRol('dueno');
});
afterAll(() => app.close());

const pedir = (metodo: 'get' | 'post' | 'patch', ruta: string, cuerpo?: object) =>
  a.con(a.api[metodo](`${RAIZ}${ruta}`), SEDE_1).send(cuerpo);
const UNA = `/${uuid(1)}`;
const buscar = (archivadas: boolean) => pedir('post', '/busquedas', { texto: '', archivadas });

describe('empresas y agencias por HTTP', () => {
  it('el dueño registra una, la encuentra y la abre sin que quede en caché', async () => {
    const creada = await pedir('post', '', pedida()).expect(201);
    expect(creada.body).toEqual({
      companiaId: uuid(1),
      nit: '900373913-4',
      razonSocial: 'Viajes del Putumayo S.A.S.',
      correo: 'pagos@viajes.com',
      telefono: null,
      credito: { plazoDias: 30, cupo: '5000000.00' },
      archivada: false,
      version: 1,
    });
    await pedir('post', '', pedida()).expect(201);
    const halladas = await buscar(false).expect(200);
    expect(halladas.body).toEqual({
      companias: [creada.body],
      hayMas: false,
      hayArchivadas: false,
    });
    const abierta = await pedir('get', UNA).expect(200);
    expect(abierta.body).toEqual(creada.body);
    for (const r of [creada, halladas, abierta])
      expect(r.headers['cache-control']).toContain('no-store');
  });

  it('editar con la versión que se vio guarda; con una vieja avisa', async () => {
    const cambio = { version: 1, credito: null };
    const r = await pedir('patch', UNA, cambio).expect(200);
    expect(r.body).toMatchObject({ credito: null, version: 2 });
    const vieja = await pedir('patch', UNA, { ...cambio, razonSocial: 'Otra' }).expect(409);
    expect(vieja.body).toMatchObject({ codigo: 'compania.version_vieja' });
    // El NIT no se corrige.
    await pedir('patch', UNA, { version: 2, nit: '800197268-4' }).expect(400);
  });

  it('el administrador la edita, pero fiarle es del dueño (#101)', async () => {
    conRol('administrador');
    const credito = { plazoDias: 15, cupo: null };
    const r = await pedir('patch', UNA, { version: 2, credito }).expect(403);
    expect(r.body).toMatchObject({ codigo: 'compania.credito_solo_dueno' });
    await pedir('post', '', pedida({ companiaId: uuid(5) })).expect(403);
    await pedir('patch', UNA, { version: 2, credito: null }).expect(200);
  });

  it('archivar la saca de la lista, no se deja editar y reactivar la devuelve', async () => {
    await pedir('post', `${UNA}/archivar`).expect(204);
    expect((await buscar(false).expect(200)).body).toMatchObject({
      companias: [],
      hayArchivadas: true,
    });
    const { version } = (await pedir('get', UNA).expect(200)).body as { version: number };
    const archivada = await pedir('patch', UNA, { version, razonSocial: 'Otra' }).expect(409);
    expect(archivada.body).toMatchObject({ codigo: 'compania.archivada' });
    await pedir('post', `${UNA}/reactivar`).expect(204);
    expect((await buscar(true).expect(200)).body).toMatchObject({ companias: [] });
  });

  it('los errores marcan el campo y un id ajeno o mal escrito responde lo mismo', async () => {
    const mal = await pedir('post', '', pedida({ companiaId: uuid(2), nit: '900373913-5' }));
    expect(mal.status).toBe(400);
    expect(mal.body).toMatchObject({ codigo: 'compania.nit_digito' });
    expect((mal.body as { campos: object }).campos).toHaveProperty('nit');
    const ajena = await pedir('get', `/${uuid(77)}`).expect(404);
    const rara = await pedir('get', '/no-es-un-id').expect(404);
    for (const r of [ajena, rara])
      expect(r.body).toMatchObject({ codigo: 'compania.no_encontrada' });
  });

  it('recepción no las ve ni las cambia', async () => {
    conRol('recepcion');
    await buscar(false).expect(403);
    await pedir('get', UNA).expect(403);
    await pedir('post', `${UNA}/archivar`).expect(403);
    conRol('administrador');
  });
});

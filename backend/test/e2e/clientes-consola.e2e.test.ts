import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RELOJ } from '../../src/compartido/aplicacion/puertos/reloj';
import { VERIFICADOR_OPERADOR } from '../../src/compartido/aplicacion/puertos/verificador-operador';
import { LECTOR_PLANES_DE_HOTELES } from '../../src/modulos/cobros/aplicacion/puertos/planes-de-hoteles';
import { BUSCADOR_HOTELES, LISTA_HOTELES } from '../../src/modulos/empresas';
import { HISTORIAL_DERECHOS } from '../../src/modulos/suscripciones';
import { LECTOR_DERECHOS } from '../../src/modulos/suscripciones/aplicacion/puertos/lector-derechos';
import { LECTOR_DERECHOS_DE_HOTELES } from '../../src/modulos/suscripciones/aplicacion/puertos/lector-derechos-de-hoteles';
import { SEDE_1, SEDE_2 } from '../unitarias/empresas/equipo-en-memoria';
import { otorgar } from '../unitarias/suscripciones/derechos-en-memoria';
import { armarAutorizacion } from './apoyo-autorizacion';

/** La lista de clientes por HTTP (#112). */
const HOTEL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SEDES = ['Centro', 'Playa', 'Norte', 'Sur'].map((nombre, i) => ({ sedeId: `s${i}`, nombre }));
let operador = true;
let vigente = true;
let cuantosHay = 1;
const pedidos: unknown[] = [];
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: RELOJ, useValue: { ahora: () => new Date('2026-12-30T15:00:00Z') } },
    { provide: VERIFICADOR_OPERADOR, useValue: { esOperador: () => Promise.resolve(operador) } },
    {
      provide: LISTA_HOTELES,
      useValue: {
        leer: (_s: unknown, pagina: unknown) => {
          pedidos.push(pagina);
          return Promise.resolve(
            vigente
              ? Array.from({ length: cuantosHay }, (_, i) => ({
                  hotelId: i === 0 ? HOTEL : `dddddddd-dddd-4ddd-8ddd-dddddddddd${10 + i}`,
                  razonSocial: 'Hotel Sol SAS',
                  registradoEn: new Date('2026-12-20T15:00:00Z'),
                  sedes: SEDES,
                }))
              : 'sin-permiso',
          );
        },
      },
    },
    {
      provide: BUSCADOR_HOTELES,
      useValue: {
        porId: (_s: unknown, hotelId: string) =>
          Promise.resolve(
            !vigente
              ? 'sin-permiso'
              : hotelId === HOTEL
                ? {
                    hotelId,
                    nit: '899999068',
                    razonSocial: 'Hotel Sol SAS',
                    registradoEn: new Date('2026-12-20T15:00:00Z'),
                    sedes: [
                      { sedeId: SEDE_1, nombre: 'Centro' },
                      { sedeId: SEDE_2, nombre: 'Playa' },
                    ],
                  }
                : null,
          ),
      },
    },
    {
      provide: HISTORIAL_DERECHOS,
      useValue: {
        ultimos: () =>
          Promise.resolve([
            {
              sedeId: SEDE_2,
              modulo: 'servicios',
              tipo: 'revocar',
              origen: 'regalo',
              venceEn: null,
              motivo: 'Terminó la feria',
              registradoEn: new Date('2026-12-28T15:00:00Z'),
            },
          ]),
      },
    },
    {
      provide: LECTOR_DERECHOS,
      useValue: {
        leer: () =>
          Promise.resolve([{ ...otorgar('servicios', '2026-12-20', null), sedeId: SEDE_2 }]),
      },
    },
    {
      provide: LECTOR_PLANES_DE_HOTELES,
      useValue: {
        leer: () => Promise.resolve([{ hotelId: HOTEL, nombre: 'Esencial', hasta: '2026-12-30' }]),
      },
    },
    {
      provide: LECTOR_DERECHOS_DE_HOTELES,
      useValue: {
        leer: () =>
          Promise.resolve([
            { ...otorgar('servicios', '2026-12-20', null), hotelId: HOTEL, sedeId: 's0' },
          ]),
      },
    },
  ]);
  app = a.app;
});
beforeEach(() => {
  [operador, vigente] = [true, true];
  pedidos.length = 0;
});
afterAll(() => app.close());

const lista = (consulta = '') => a.con(a.api.get(`/api/v1/consola/hoteles${consulta}`));

describe('la lista de clientes', () => {
  it('da los hoteles con su plan y sus módulos, tres nombres de sede y sin guardarse en caché', async () => {
    const r = await lista().expect(200);
    expect(r.body).toEqual({
      clientes: [
        {
          hotelId: HOTEL,
          razonSocial: 'Hotel Sol SAS',
          registradoEn: '2026-12-20T15:00:00.000Z',
          sedes: { cuantas: 4, nombres: ['Centro', 'Playa', 'Norte'] },
          plan: { nombre: 'Esencial', estado: 'vencido', ultimoDia: '2026-12-29' },
          modulos: [{ modulo: 'servicios', sedes: 1 }],
        },
      ],
      siguiente: null,
    });
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('con más de una página dice desde dónde seguir', async () => {
    cuantosHay = 26;
    const body = (await lista('').expect(200)).body as { clientes: unknown[] };
    cuantosHay = 1;
    expect(body).toMatchObject({ siguiente: 'dddddddd-dddd-4ddd-8ddd-dddddddddd34' });
    expect(body.clientes).toHaveLength(25);
  });

  it('sigue desde el hotel que se le pide y rechaza lo que no entiende', async () => {
    await lista(`?cursor=${HOTEL}`).expect(200);
    expect(pedidos).toEqual([{ despuesDe: HOTEL, cuantos: 26 }]);
    for (const mala of ['?cursor=1', '?cursor=', '?cuantos=500', '?nit=899999068'])
      await lista(mala).expect(400);
    expect(pedidos).toHaveLength(1);
  });

  it('solo para operadores, también si deja de serlo entre la guarda y la lectura', async () => {
    vigente = false;
    expect((await lista().expect(403)).body).toMatchObject({ codigo: 'consola.solo_operador' });
    operador = false;
    await lista().expect(403);
    expect(pedidos).toHaveLength(1);
  });
});

describe('la ficha de un cliente', () => {
  const ficha = (id: string) => a.con(a.api.get(`/api/v1/consola/hoteles/${id}`));

  it('trae el NIT, el plan y lo que tiene cada sede, sin guardarse en caché', async () => {
    const r = await ficha(HOTEL.toUpperCase()).expect(200);
    expect(r.body).toEqual({
      hotelId: HOTEL,
      nit: '899999068',
      razonSocial: 'Hotel Sol SAS',
      registradoEn: '2026-12-20T15:00:00.000Z',
      plan: { nombre: 'Esencial', estado: 'vencido', ultimoDia: '2026-12-29' },
      sedes: [
        { sedeId: SEDE_1, nombre: 'Centro', modulos: [] },
        {
          sedeId: SEDE_2,
          nombre: 'Playa',
          modulos: [expect.objectContaining({ modulo: 'servicios', estado: 'activo' })],
        },
      ],
      historial: [
        {
          sedeId: SEDE_2,
          modulo: 'servicios',
          tipo: 'revocar',
          origen: 'regalo',
          venceEn: null,
          motivo: 'Terminó la feria',
          registradoEn: '2026-12-28T15:00:00.000Z',
        },
      ],
    });
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('un hotel que no existe y un id que no lo es responden igual', async () => {
    for (const id of [SEDE_1, 'x', '899999068']) {
      expect((await ficha(id).expect(404)).body).toMatchObject({
        codigo: 'consola.hotel_inexistente',
      });
    }
  });

  it('quien no es operador, o deja de serlo a mitad, no la ve', async () => {
    operador = false;
    await ficha(HOTEL).expect(403);
    [operador, vigente] = [true, false];
    expect((await ficha(HOTEL).expect(403)).body).toMatchObject({
      codigo: 'consola.solo_operador',
    });
  });
});

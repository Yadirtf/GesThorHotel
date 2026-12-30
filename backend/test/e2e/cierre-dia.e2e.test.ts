import { Dinero, type Fecha, fechaEn, horaEn, sumarDias } from '@gesthor/dominio';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import {
  REPOSITORIO_CIERRES,
  type RepositorioCierres,
} from '../../src/modulos/cierre-dia/aplicacion/puertos/cierres';
import { NOMBRES_DEL_CIERRE } from '../../src/modulos/cierre-dia/aplicacion/puertos/nombres';
import { reunirPendientes } from '../../src/modulos/cierre-dia/aplicacion/reunir-pendientes';
import { esquemaCerrarDia } from '../../src/modulos/cierre-dia/presentacion/esquemas-cierre';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { uuid } from '../unitarias/habitaciones/inventario-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Cerrar el día por HTTP (#109), con los cierres en memoria. */
const RUTA = '/api/v1/cierre-dia';
const [LLEGA, SALE, VENCIDA, ANA] = [uuid(1), uuid(2), uuid(3), uuid(4)];
const AHORA = new Date();
const NOCHE = sumarDias(fechaEn(AHORA, ZONA_HOTEL), horaEn(AHORA, ZONA_HOTEL) < '05:00' ? -1 : 0);
const AYER = sumarDias(NOCHE, -1);
const BUENA = { reservaId: LLEGA, penalidadVista: '0.00', senalesVistas: false };
let ultimo: Fecha | null = null;
let marcadas = new Set<string>();
let senales = new Set<string>();
const pendientes = () =>
  reunirPendientes({
    llegadas: {
      cuantas: 101,
      primeras: [
        {
          ...{ reservaId: LLEGA, habitacionId: 'h1' },
          noLlego: { penalidad: Dinero.cero(), hastaCuando: NOCHE },
        },
        { reservaId: VENCIDA, habitacionId: 'h2', noLlego: null },
      ],
    },
    salidas: { cuantas: 1, primeras: [{ reservaId: SALE, habitacionId: 'h2' }] },
    cajas: { cuantas: 1, primeras: [{ abiertaPor: ANA, abiertaEn: AHORA }] },
    conSenales: new Set([LLEGA]),
    numeros: new Map([
      ['h1', '101'],
      ['h2', '102'],
    ]),
  });
const repositorio: RepositorioCierres = {
  leer: () => Promise.resolve({ ultimo, pendientes: pendientes() }),
  cambiar: (_contexto, trabajo) =>
    trabajo({
      ultimo,
      conSenales: (ids) => Promise.resolve(new Set(ids.filter((id) => senales.has(id)))),
      marcarNoLlegaron: (marcas) => {
        marcadas = new Set(marcas.map((m) => m.reservaId));
        return Promise.resolve(true);
      },
      yaMarcadas: (ids) => Promise.resolve(ids.every((id) => marcadas.has(id))),
      cerrar: ({ hasta }) => Promise.resolve(void (ultimo = hasta)),
      registrar: () => Promise.resolve(),
    }),
};
const fechas = { entrada: AYER, salida: NOCHE };
const nombres = {
  reservas: (_: unknown, ids: readonly string[]) =>
    Promise.resolve(
      // La reserva trae más de lo que la pantalla dice.
      ids.map((reservaId) => ({ reservaId, numero: 7, huesped: 'Luz', total: 'x', ...fechas })),
    ),
  personas: () => Promise.resolve(new Map([[ANA, 'Ana']])),
};

let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const conRol = (rol: RolSede) => {
  const sedes = [{ sedeId: SEDE_1, nombre: 'Centro', rol }];
  a.darAccesos({ miembroId: MIEMBRO, esDueno: false, sedes });
};
const ver = () => a.con(a.api.get(RUTA), SEDE_1);
const cerrar = (cambios: object = {}) =>
  a.con(a.api.post(RUTA), SEDE_1).send({ desde: AYER, hasta: AYER, noLlegaron: [], ...cambios });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_CIERRES, useValue: repositorio },
    { provide: NOMBRES_DEL_CIERRE, useValue: nombres },
  ]);
  app = a.app;
});
beforeEach(() => {
  ultimo = null;
  marcadas = new Set();
  senales = new Set();
  conRol('recepcion');
});
afterAll(() => app.close());

describe('el cierre del día por HTTP', () => {
  it('dice qué falta con lo justo, y no se guarda en el navegador', async () => {
    const r = await ver().expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const reserva = { numero: 7, huesped: 'Luz', ...fechas };
    expect(r.body).toEqual({
      ...{ ultimoCerrado: null, porCerrar: { desde: AYER, hasta: AYER } },
      llegadas: [
        {
          ...{ reservaId: LLEGA, habitacion: '101', ...reserva },
          ...{ noLlego: { penalidad: '0.00', hastaCuando: NOCHE }, conSenales: true },
        },
        { reservaId: VENCIDA, habitacion: '102', ...reserva, noLlego: null, conSenales: false },
      ],
      hayMasLlegadas: true,
      salidas: [{ reservaId: SALE, habitacion: '102', ...reserva }],
      hayMasSalidas: false,
      cajas: [{ persona: 'Ana', abiertaEn: AHORA.toISOString() }],
      hayMasCajas: false,
    });
  });

  it('cierra, repetir da lo mismo, y una marca que no se aplicó se dice', async () => {
    const marca = { reservaId: LLEGA.toUpperCase(), penalidadVista: '0.00', senalesVistas: false };
    // Apareció un consumo después de mirar: primero lo ve.
    senales.add(LLEGA);
    const sorpresa = await cerrar({ noLlegaron: [marca] }).expect(409);
    expect(sorpresa.body).toMatchObject({ codigo: 'cierre.cambio' });
    marca.senalesVistas = true;
    const r = await cerrar({ noLlegaron: [marca] }).expect(200);
    expect(r.body).toMatchObject({ ultimoCerrado: AYER, porCerrar: null });
    expect(marcadas).toEqual(new Set([LLEGA]));
    await cerrar({ noLlegaron: [marca] }).expect(200);
    const otra = await cerrar({ noLlegaron: [{ ...marca, reservaId: SALE }] }).expect(409);
    expect(otra.body).toMatchObject({ codigo: 'cierre.ya_cerrado' });
    const hoy = await cerrar({ desde: NOCHE, hasta: NOCHE }).expect(409);
    expect(hoy.body).toMatchObject({ codigo: 'cierre.nada_por_cerrar' });
  });

  it.each([
    ['fecha imposible', { hasta: '2027-02-31' }],
    ['sin las marcas', { noLlegaron: undefined }],
    ['un dato de más', { fecha: AYER }],
    ['los días al revés', { desde: NOCHE }],
    ['sin decir si vio las señales', { noLlegaron: [{ ...BUENA, senalesVistas: undefined }] }],
    ['cobro mal escrito', { noLlegaron: [{ ...BUENA, penalidadVista: '-1' }] }],
    ['la misma dos veces', { noLlegaron: [BUENA, BUENA] }],
  ])('no acepta %s', (_, cambios) => {
    const bueno = { desde: AYER, hasta: AYER, noLlegaron: [BUENA] };
    expect(esquemaCerrarDia.safeParse(bueno).success).toBe(true);
    expect(esquemaCerrarDia.safeParse({ ...bueno, ...cambios }).success).toBe(false);
  });

  it('400 si el pedido no sirve, sin cerrar nada', async () => {
    await cerrar({ fecha: AYER }).expect(400);
    expect(ultimo).toBeNull();
  });

  it('solo con el permiso de reservas', async () => {
    conRol('camarera');
    await ver().expect(403);
    await cerrar().expect(403);
  });
});

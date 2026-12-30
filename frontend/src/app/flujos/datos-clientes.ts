// Datos de los flujos de clientes en la consola (#112, #74). Solo para pruebas.
import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, PERFIL } from './app-falsa';
import { SEDE_A, SEDE_B } from './datos-equipo';

export const BUSCAR = 'POST /api/v1/consola/hoteles/consultas';
export const DAR = 'POST /api/v1/consola/cortesias';
export const RETIRAR = 'POST /api/v1/consola/cortesias/retiros';
export const LISTA = 'GET /api/v1/consola/hoteles';
export const NIT = '800197268';
export const HOTEL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export const VER = 'GET /api/v1/consola/hoteles/{hotelId}';
export const RUTA = '/consola/clientes';
export const RUTA_FICHA = `${RUTA}/${HOTEL}`;

export const modulo = (cambios: object = {}) => ({
  modulo: 'servicios',
  estado: 'activo',
  origen: 'prueba',
  venceEn: '2026-12-29T05:00:00.000Z',
  ...cambios,
});
export const hotel = (modulos: object[] = [], sedes = 1) => ({
  hotelId: HOTEL,
  nit: NIT,
  razonSocial: 'Hotel Sol SAS',
  sedes: [
    { sedeId: SEDE_A, nombre: 'Centro', modulos },
    { sedeId: SEDE_B, nombre: 'Playa', modulos: [] },
  ].slice(0, sedes),
});
export const ficha = (modulos: object[] = [], sedes = 1, cambios: object = {}) => ({
  ...hotel(modulos, sedes),
  registradoEn: '2026-12-20T15:00:00.000Z',
  plan: null,
  historial: [],
  ...cambios,
});
export const cliente = (cambios: object = {}) => ({
  hotelId: HOTEL,
  razonSocial: 'Hotel Sol SAS',
  registradoEn: '2026-12-20T15:00:00.000Z',
  sedes: { cuantas: 1, nombres: ['Centro'] },
  plan: null,
  modulos: [],
  ...cambios,
});

/** Quien administra GesThorHotel; el NIT de ejemplo existe y los demás no. */
export const conClientes = (otros: Manejadores = {}): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, operador: true }),
  [LISTA]: () => exito({ clientes: [cliente()], siguiente: null }),
  [VER]: () => exito(ficha()),
  [BUSCAR]: (cuerpo) =>
    (cuerpo as { nit: string }).nit === NIT
      ? exito(hotel())
      : error(404, 'consola.hotel_no_encontrado'),
  ...otros,
});

import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

// Datos de los flujos de pruebas y regalos (#74). Solo para pruebas.
import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, PERFIL } from './app-falsa';
import { SEDE_A, SEDE_B } from './datos-equipo';

export const BUSCAR = 'POST /api/v1/consola/hoteles/consultas';
export const DAR = 'POST /api/v1/consola/cortesias';
export const NIT = '800197268';
export const HOTEL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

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

/** Quien administra GesThorHotel; el NIT de ejemplo existe y los demás no. */
export const conCortesias = (
  encontrado: object = hotel(),
  otros: Manejadores = {},
): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, operador: true }),
  [BUSCAR]: (cuerpo) =>
    (cuerpo as { nit: string }).nit === NIT
      ? exito(encontrado)
      : error(404, 'consola.hotel_no_encontrado'),
  ...otros,
});

export const RUTA = '/consola/pruebas';

export async function buscarHotel(usuario: UserEvent, nit = NIT): Promise<void> {
  const campo = await screen.findByLabelText(/^NIT del hotel/);
  await usuario.clear(campo);
  await usuario.type(campo, nit);
  await usuario.click(screen.getByRole('button', { name: 'Buscar' }));
}

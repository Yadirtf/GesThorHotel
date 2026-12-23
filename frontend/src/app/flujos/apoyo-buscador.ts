import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { exito } from '@gesthor/dominio';

import { CON_SESION, type Manejadores, PERFIL, renderizarApp } from './app-falsa';
import { SEDE_A } from './datos-equipo';
import { acceso, encontrada } from './datos-huespedes';
import { hotelVivo, TODO } from './datos-limpieza';
import { conReservas, POR_NUMERO, reservaDe } from './datos-reservas';

// Apoyo de los flujos del buscador (solo pruebas).
export const POR_NOMBRE = 'POST /api/v1/huespedes/busquedas-por-nombre';
export const HISTORIAL = 'GET /api/v1/reservas/de-huesped/{huespedId}';
export const luzEncontrada = { huespedes: [encontrada], hayMas: false };
export const conPin: Manejadores = {
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
};
export const delHistorial = (cambio: object = {}) => {
  const { reservaId, numero, entrada, salida, tipo, total, cancelacion } = reservaDe();
  return {
    ...{ reservaId, numero, entrada, salida, tipo, total, cancelacion },
    ...{ sedeId: SEDE_A, sede: 'Centro' },
    ...cambio,
  };
};

/** Recepción, con huéspedes, reservas y habitaciones. */
export const abrirApp = (cambio: Manejadores = {}, ruta = '/') =>
  renderizarApp(ruta, {
    ...hotelVivo().manejadores,
    ...conReservas(),
    ...CON_SESION,
    'GET /api/v1/mi-acceso': () =>
      exito(acceso('reservas.gestionar', 'huespedes.gestionar', ...TODO)),
    [POR_NOMBRE]: () => exito(luzEncontrada),
    [POR_NUMERO]: () => exito(reservaDe()),
    [HISTORIAL]: () => exito({ reservas: [delHistorial()], hayMas: false }),
    ...cambio,
  });

export const abrirBuscador = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Buscar' }));
  return screen.getByRole('dialog', { name: 'Buscar' });
};
export const atajo = (tecla = 'k') =>
  fireEvent.keyDown(document.body, { key: tecla, ctrlKey: true });

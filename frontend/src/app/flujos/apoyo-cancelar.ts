import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { exito, sumarDias } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { CANCELAR, conReservas, COSTO, HOY, reservaDe, ULTIMAS } from './datos-reservas';

// Apoyo de los flujos de cancelar (solo pruebas).
/** El 20 % de la reserva de ejemplo. */
export const COBRO = '36000.00';
export const costo =
  (penalidad: string, otros: object = {}) =>
  () =>
    exito({
      gratisHasta: { fecha: sumarDias(HOY, 1), hora: '15:00' },
      nuncaGratis: false,
      opciones: [
        { motivo: 'huesped', penalidad },
        { motivo: 'hotel', penalidad: '0.00' },
      ],
      ...otros,
    });
/** Queda como se pidió. */
export const cancela = (cuerpo: unknown) => {
  const { motivo, penalidadVista } = cuerpo as Record<string, unknown>;
  return exito(reservaDe({ cancelacion: { motivo, penalidad: penalidadVista }, cancelable: [] }));
};
export const abrirReservas = (cambio: Manejadores = {}, reserva: object = {}) =>
  renderizarApp('/reservas', {
    ...conReservas(),
    [ULTIMAS]: () => exito({ reservas: [reservaDe(reserva)], siguiente: null }),
    [COSTO]: costo('0.00'),
    [CANCELAR]: cancela,
    ...cambio,
  });
export const tocar = async (nombre: string | RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name: nombre }));
};
export const abrirPregunta = () => tocar('Cancelar reserva 1042, Luz Marina Pérez');

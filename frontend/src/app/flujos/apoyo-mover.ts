import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { conAncho, conCalendario, dia, estadiaDe, habitacionDe } from './datos-calendario';
import { FAMILIAR, reservaDe } from './datos-reservas';

/** Mover una reserva y cambiarle las fechas desde el calendario (#85). */
export const COTIZAR_CAMBIO = 'GET /api/v1/reservas/{reservaId}/cambio';
export const CAMBIAR = 'PUT /api/v1/reservas/{reservaId}/estadia';
export const cotizado = (cambio: object = {}) => ({
  ...{ totalAntes: '360000.00', total: '360000.00', agregadas: 0, quitadas: 0, otroTipo: false },
  ...{ gratisHasta: null, cancelarCuesta: false, ...cambio },
});
export const HOTEL = [
  habitacionDe('201', [estadiaDe({ entrada: dia(1), salida: dia(3), version: 4 })]),
  habitacionDe('202'),
  habitacionDe('203', [], { tipoId: FAMILIAR }),
];
export async function abrir(
  extra: Manejadores = {},
  hotel: readonly object[] = HOTEL,
  boton = 'Cambiar habitación o fechas',
) {
  vi.stubGlobal('matchMedia', conAncho(90));
  const app = renderizarApp('/calendario', {
    ...conCalendario(hotel),
    [COTIZAR_CAMBIO]: () => exito(cotizado()),
    [CAMBIAR]: () => exito(reservaDe({ total: '360000.00' })),
    ...extra,
  });
  await userEvent.click(await screen.findByRole('button', { name: /^Luz Marina Pérez/ }));
  await userEvent.click(screen.getByRole('button', { name: boton }));
  return {
    ...app,
    dialogo: await screen.findByRole('dialog', { name: 'Cambiar la reserva 1042' }),
  };
}
export const elegir = (id: string) =>
  userEvent.selectOptions(screen.getByLabelText('Habitación'), id);
export const salirEl = (n: number) => {
  fireEvent.change(screen.getByLabelText('Salida'), { target: { value: dia(n) } });
};
export const guardar = () => screen.findByRole('button', { name: 'Guardar el cambio' });
/** Pasado el medio segundo en que un toque apurado no cuenta. */
export const tocar = async (boton: HTMLElement) => {
  await new Promise((listo) => setTimeout(listo, 550));
  await userEvent.click(boton);
};

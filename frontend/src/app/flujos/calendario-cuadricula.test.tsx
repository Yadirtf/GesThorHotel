import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderizarApp } from './app-falsa';
import {
  CALENDARIO,
  conAncho,
  conCalendario,
  dia,
  estadiaDe,
  habitacionDe,
} from './datos-calendario';
import { FAMILIAR, RESERVAR } from './datos-reservas';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const HOTEL = [
  habitacionDe('201', [estadiaDe()]),
  habitacionDe('202'),
  habitacionDe('203', [], { estado: 'fuera-de-servicio' }),
];
const enPantallaAncha = () => {
  vi.stubGlobal('matchMedia', conAncho(90));
};
const cuadricula = () => screen.findByRole('grid', { name: 'Reservas por habitación y día' });

describe('calendario en el computador: la cuadrícula', () => {
  it('muestra dos semanas y abre la reserva que se toca', async () => {
    enPantallaAncha();
    const { enrutador, de } = renderizarApp('/calendario', conCalendario(HOTEL));
    const grid = await cuadricula();
    // Desde ayer: así se lee el nombre de quien sale hoy.
    expect(de(CALENDARIO)[0]?.consulta).toEqual({ desde: dia(-1), noches: 14 });
    // Los días y «Habitación».
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(15);
    await userEvent.click(
      within(grid).getByRole('button', { name: /^Luz Marina Pérez.*Llega hoy/ }),
    );
    const hoja = screen.getByRole('dialog', { name: 'Luz Marina Pérez' });
    expect(within(hoja).getByText('201, Doble')).toBeVisible();
    await userEvent.click(within(hoja).getByRole('link', { name: 'Ver la reserva' }));
    expect(enrutador.state.location.pathname).toBe('/reservas');
    expect(enrutador.state.location.state.buscada).toMatchObject({ que: 'reserva', id: '1042' });
  });

  it('se recorre con las flechas y un solo tabulador; Enter reserva la primera noche libre', async () => {
    enPantallaAncha();
    const { enrutador } = renderizarApp('/calendario', conCalendario(HOTEL));
    const grid = await cuadricula();
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    const reserva = within(grid).getByRole('button', { name: /^Luz Marina/ });
    reserva.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toHaveAccessibleName(/^Reservar la 201/);
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toHaveAccessibleName(/^Reservar la 202/);
    expect(document.activeElement).toHaveAttribute('tabindex', '0');
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    await userEvent.keyboard('{Enter}');
    // Es la de esta noche: puede ser para quien ya está en recepción.
    await userEvent.click(await screen.findByRole('button', { name: 'No, reservar desde hoy' }));
    expect(enrutador.state.location.pathname).toBe('/reservas/nueva');
  });

  it('el hueco de esta noche también sirve para recibir a quien ya llegó', async () => {
    enPantallaAncha();
    const { enrutador } = renderizarApp('/calendario', conCalendario(HOTEL));
    const hueco = within(await cuadricula()).getByRole('button', { name: /^Reservar la 202/ });
    hueco.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, recibirlo ahora' }));
    expect(enrutador.state.location.pathname).toBe('/reservas/recibir');
  });

  it('de madrugada también ofrece recibirlo: es cuando más llegan sin reservar', async () => {
    enPantallaAncha();
    vi.useFakeTimers({ now: new Date(`${dia(0)}T07:00:00Z`), toFake: ['Date'] });
    renderizarApp('/calendario', conCalendario(HOTEL));
    within(await cuadricula())
      .getByRole('button', { name: /^Reservar la 202/ })
      .focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('button', { name: 'Sí, recibirlo ahora' })).toBeVisible();
    vi.useRealTimers();
  });

  it('en un hueco ancho reserva la noche que se toca', async () => {
    enPantallaAncha();
    const { enrutador, de } = renderizarApp('/calendario', conCalendario(HOTEL));
    const hueco = within(await cuadricula()).getByRole('button', { name: /^Reservar la 202/ });
    const noche = hueco.querySelector(`[data-noche="${dia(3)}"]`);
    if (!noche) throw new Error('No está la noche');
    await userEvent.click(noche);
    expect(enrutador.state.location.pathname).toBe('/reservas/nueva');
    await userEvent.click(await screen.findByRole('button', { name: /sin sus datos/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
    await waitFor(() => {
      expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ entrada: dia(3), salida: dia(4) });
    });
  });

  it('una sin datos se reconoce por su número, y si cambió de tipo se dice', async () => {
    enPantallaAncha();
    const otra = estadiaDe({ huesped: null, tipoVendidoId: FAMILIAR });
    renderizarApp('/calendario', conCalendario([habitacionDe('201', [otra])]));
    await userEvent.click(await screen.findByRole('button', { name: /^Reserva 1042/ }));
    expect(screen.getByText('Se le vendió Familiar.')).toBeVisible();
  });

  it('agrupa por tipo y puede mostrar un solo día', async () => {
    enPantallaAncha();
    const { enrutador } = renderizarApp('/calendario', conCalendario(HOTEL));
    const grid = await cuadricula();
    expect(within(grid).getByRole('rowheader', { name: 'Piso 2' })).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Por tipo' }));
    expect(within(await cuadricula()).getByRole('rowheader', { name: 'Doble' })).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Un día' }));
    expect(enrutador.state.location.search).toEqual({ por: 'tipo', ver: 'dia' });
    expect(await screen.findByRole('button', { name: 'Reservar la 202' })).toBeVisible();
  });

  it('no tiene fallas de accesibilidad', async () => {
    enPantallaAncha();
    renderizarApp('/calendario', conCalendario(HOTEL));
    const grid = await cuadricula();
    const { violations } = await axe.run(grid, { rules: { 'color-contrast': { enabled: false } } });
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html ?? ''}`)).toEqual([]);
  });
});

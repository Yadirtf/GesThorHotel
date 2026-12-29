import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { sumarDias } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { abrirReservas } from './apoyo-cancelar';
import { conAncho, conCalendario, dia, estadiaDe, habitacionDe } from './datos-calendario';
import { llegadaDe } from './datos-check-in';
import { SALE } from './datos-llegadas';
import { HOY } from './datos-reservas';
import { AYER, cierreDe } from './datos-salida';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const OTRO = {
  ...SALE,
  reservaId: `${SALE.reservaId.slice(0, -1)}9`,
  numero: 1009,
  huesped: 'Eva Ríos',
};
const PERMISOS = ['folios.gestionar', 'estados.gestionar'];

describe('quién ya salió (#102)', () => {
  it('en Llegadas queda atenuado, dice cuántos faltan y lleva al check-out', async () => {
    const hotel = [
      habitacionDe('201', [{ ...SALE, alojado: true, yaSalio: true }]),
      habitacionDe('202', [{ ...OTRO, alojado: true }]),
    ];
    renderizarApp('/llegadas?ver=salen', conCalendario(hotel, ...PERMISOS));
    const lista = within(await screen.findByRole('list', { name: 'Salen' }));
    expect(screen.getByText('Falta 1 por salir.')).toBeVisible();
    expect(lista.getByText('Ya salió')).toBeVisible();
    expect(lista.getByRole('link', { name: /^Ver la cuenta.*Pedro Rojas/ })).toBeVisible();
    expect(lista.getByRole('link', { name: /^Ir al check-out.*Eva Ríos/ })).toBeVisible();
    expect(lista.queryByRole('link', { name: /check-in/ })).toBeNull();
  });

  it('en Llegadas, a quien sale sin check-in se le ofrece hacerlo', async () => {
    renderizarApp('/llegadas?ver=salen', conCalendario([habitacionDe('201', [SALE])], ...PERMISOS));
    const lista = within(await screen.findByRole('list', { name: 'Salen' }));
    expect(lista.getByRole('link', { name: /^Hacer check-in/ })).toBeVisible();
    expect(lista.getByRole('link', { name: /^Ver la cuenta/ })).toBeVisible();
  });

  it('en el calendario lo dice y no se alarga', async () => {
    vi.stubGlobal('matchMedia', conAncho(90));
    const salio = estadiaDe({ entrada: dia(-1), salida: dia(0), alojado: true, yaSalio: true });
    renderizarApp('/calendario', conCalendario([habitacionDe('201', [salio])], ...PERMISOS));
    await userEvent.click(
      await screen.findByRole('button', { name: /Luz Marina Pérez.*Ya salió/ }),
    );
    const hoja = within(await screen.findByRole('dialog'));
    expect(hoja.getByText('Ya salió')).toBeVisible();
    expect(hoja.queryByRole('button', { name: 'Alargar la estadía' })).toBeNull();
    expect(hoja.getByRole('link', { name: /^Ver la cuenta/ })).toBeVisible();
  });

  it('en Reservas reemplaza a «Alojado» y ya no se alarga', async () => {
    const reserva = { entrada: AYER, salida: HOY, llegada: llegadaDe(), cierre: cierreDe('s1') };
    abrirReservas({}, reserva);
    const lista = within(await screen.findByRole('list', { name: 'Últimas reservas' }));
    expect(lista.getByText('Ya salió')).toBeVisible();
    expect(lista.queryByText('Alojado')).toBeNull();
    expect(lista.queryByRole('link', { name: /Alargar/ })).toBeNull();
    expect(lista.getByRole('link', { name: /^Ver hoja de llegada/ })).toBeVisible();
  });

  it('si terminó y nadie hizo el check-out, se nota', async () => {
    const reserva = { entrada: sumarDias(HOY, -3), salida: AYER, llegada: llegadaDe() };
    abrirReservas({}, reserva);
    expect(await screen.findByText('Sin check-out')).toBeVisible();
    cleanup();
    abrirReservas({}, { ...reserva, llegada: null });
    expect(await screen.findByRole('link', { name: /^Anotar que se alojó/ })).toBeVisible();
  });
});

import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, PERFIL, renderizarApp } from './app-falsa';
import {
  CALENDARIO,
  calendarioDe,
  conAncho,
  conCalendario,
  dia,
  estadiaDe,
  H202,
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

describe('calendario en el celular: un día', () => {
  it('dice quién llega, qué está libre y hasta cuándo, y filtra', async () => {
    const { de, enrutador } = renderizarApp('/calendario', conCalendario(HOTEL));
    expect(await screen.findByRole('button', { name: /Llega Luz Marina Pérez/ })).toBeVisible();
    expect(screen.getByText('Libre 8 noches o más')).toBeVisible();
    expect(screen.getByText('Hoy está fuera de servicio')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reservar la 203' })).toBeNull();
    expect(de(CALENDARIO)[0]?.consulta).toEqual({ desde: dia(0), noches: 8 });
    await userEvent.click(screen.getByRole('radio', { name: 'Libres 1' }));
    expect(screen.queryByText('201')).toBeNull();
    expect(enrutador.state.location.search).toEqual({ solo: 'libres' });
    await userEvent.click(screen.getByRole('radio', { name: 'Salen 0' }));
    expect(screen.getByRole('status')).toHaveTextContent('Nadie sale este día.');
  });

  it('pasa de día en día y lo deja en la dirección', async () => {
    const { enrutador, de } = renderizarApp('/calendario', conCalendario(HOTEL));
    await screen.findByText('201');
    await userEvent.click(screen.getByRole('button', { name: 'Día siguiente' }));
    expect(enrutador.state.location.search).toEqual({ desde: dia(1) });
    await waitFor(() => {
      expect(de(CALENDARIO).at(-1)?.consulta).toEqual({ desde: dia(1), noches: 8 });
    });
    expect(await screen.findByText(/^Mañana, /)).toBeVisible();
    expect(await screen.findByText(/Se queda/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    expect(enrutador.state.location.search).toEqual({});
  });

  it('reservar la 202: llega a la nueva reserva con ella, y es la que se pide', async () => {
    const { enrutador, de } = renderizarApp('/calendario', conCalendario(HOTEL));
    await userEvent.click(await screen.findByRole('button', { name: 'Reservar la 202' }));
    expect(enrutador.state.location.pathname).toBe('/reservas/nueva');
    expect(await screen.findByText(/la que elegiste en el calendario/)).toHaveTextContent('202');
    expect(screen.queryByText('Seguimos donde ibas')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /sin sus datos/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
    await waitFor(() => {
      expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ habitacionId: H202, entrada: dia(0) });
    });
  });

  it('si había otra a medio llenar avisa de quién es, y empezar de nuevo conserva el hueco', async () => {
    const { enrutador } = renderizarApp('/calendario', conCalendario(HOTEL));
    await userEvent.click(await screen.findByRole('button', { name: 'Reservar la 202' }));
    await userEvent.click(await screen.findByRole('button', { name: /sin sus datos/ }));
    await userEvent.click(
      within(screen.getByRole('main')).getByRole('link', { name: 'Calendario' }),
    );
    expect(enrutador.state.location.pathname).toBe('/calendario');
    await userEvent.click(await screen.findByRole('button', { name: 'Reservar la 202' }));
    expect(await screen.findByText('Seguimos donde ibas')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Empezar de nuevo' }));
    expect(screen.queryByText('Seguimos donde ibas')).toBeNull();
    expect(screen.getByText(/la que elegiste en el calendario/)).toHaveTextContent('202');
    expect(screen.getByRole('button', { name: /sin sus datos/ })).toBeVisible();
  });

  it('elegir otro tipo suelta la habitación', async () => {
    const { de } = renderizarApp('/calendario', conCalendario(HOTEL));
    await userEvent.click(await screen.findByRole('button', { name: 'Reservar la 202' }));
    await screen.findByText(/la que elegiste en el calendario/);
    await userEvent.click(screen.getByRole('radio', { name: /Familiar/ }));
    expect(screen.queryByText(/la que elegiste en el calendario/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /sin sus datos/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
    await waitFor(() => {
      expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ habitacionId: null, tipoId: FAMILIAR });
    });
  });

  it('si otra persona la reservó primero lo dice, y al retomar ya no la pide', async () => {
    const { de } = renderizarApp('/calendario', {
      ...conCalendario(HOTEL),
      [RESERVAR]: () => error(409, 'reserva.habitacion_ocupada'),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Reservar la 202' }));
    await screen.findByText(/la que elegiste en el calendario/);
    await userEvent.click(screen.getByRole('button', { name: /sin sus datos/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
    expect(await screen.findByText(/La habitación que elegiste ya no está libre/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Retomar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Crear reserva' }));
    await waitFor(() => {
      expect(de(RESERVAR).at(-1)?.cuerpo).toMatchObject({ habitacionId: null });
    });
  });
});

describe('calendario: límites y fallas', () => {
  it('con PIN no pasa de dos semanas y dice cómo ver más', async () => {
    enPantallaAncha();
    const { de } = renderizarApp(`/calendario?desde=${dia(60)}`, {
      ...conCalendario(HOTEL),
      ...CON_SESION,
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
    });
    await cuadricula();
    expect(de(CALENDARIO)[0]?.consulta).toEqual({ desde: dia(0), noches: 14 });
    expect(screen.getByText(/Con PIN ves hasta el/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Una semana después' }));
    expect(de(CALENDARIO).every((l) => l.consulta?.['desde'] === dia(0))).toBe(true);
  });

  it('sin internet se puede reintentar; lo ya leído sigue a la vista', async () => {
    let falla = true;
    renderizarApp('/calendario', {
      ...conCalendario(HOTEL),
      [CALENDARIO]: (...a) => (falla ? error(500) : calendarioDe(HOTEL)(...a)),
    });
    expect(await screen.findByText('No pudimos cargar el calendario')).toBeVisible();
    falla = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('201')).toBeVisible();
  });

  it('si los otros días no cargan, sigue lo que había y dice de cuándo es', async () => {
    renderizarApp('/calendario', {
      ...conCalendario(HOTEL),
      [CALENDARIO]: (...a) =>
        a[2]?.['desde'] === dia(0)
          ? calendarioDe(HOTEL)(...a)
          : error(403, 'cuenta.requiere_contrasena'),
    });
    await screen.findByText('201');
    await userEvent.click(screen.getByRole('button', { name: 'Día siguiente' }));
    expect(await screen.findByText('No pudimos cargar esos días')).toBeVisible();
    expect(screen.getByText('201')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Ir a hoy' }));
    await waitFor(() => {
      expect(screen.queryByText('No pudimos cargar esos días')).toBeNull();
    });
  });

  it('sin habitaciones invita a crearlas a quien puede', async () => {
    renderizarApp('/calendario', conCalendario([], 'habitaciones.gestionar'));
    expect(await screen.findByText(/Aún no hay habitaciones/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Agregar habitaciones' })).toBeVisible();
  });

  it('si la API dice que ya no puede verlo, no se sigue mostrando', async () => {
    const { de } = renderizarApp('/calendario', {
      ...conCalendario(HOTEL),
      [CALENDARIO]: () => error(403),
    });
    expect(await screen.findByText(/Tu rol ya no ve las reservas/)).toBeVisible();
    expect(de(CALENDARIO)).toHaveLength(1);
  });
});

import axe from 'axe-core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { type Manejadores, error, renderizarApp } from './app-falsa';
import { CALENDARIO, calendarioDe, conAncho, conCalendario, dia } from './datos-calendario';
import { DE_AYER, HOTEL, LLEGA, SALE } from './datos-llegadas';

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const PERMISOS = ['folios.gestionar', 'estados.gestionar'];
const abrir = (extra: Manejadores = {}, hotel: readonly object[] = HOTEL, ruta = '/llegadas') =>
  renderizarApp(ruta, { ...conCalendario(hotel, ...PERMISOS), ...extra });
const lista = (nombre: string) => screen.findByRole('list', { name: nombre });
const fila = async (nombre: string, texto: string | RegExp) =>
  within((await within(await lista(nombre)).findByText(texto)).closest('li') ?? document.body);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('llegadas y salidas (#88)', () => {
  it('en el computador se ven a la par, con lo que falta para recibir', async () => {
    vi.stubGlobal('matchMedia', conAncho(90));
    const { de } = abrir();
    expect(await screen.findByRole('heading', { name: 'Llegan 4' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Salen 1' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Llegaban ayer 1' })).toBeVisible();
    expect(
      screen.getByText('1 por limpiar · 1 con salida por confirmar · 1 fuera de servicio'),
    ).toBeVisible();
    expect(de(CALENDARIO)[0]?.consulta).toEqual({ noches: 1 });

    expect(
      (await fila('Llegan', '201 · Luz Marina Pérez')).getByText('Habitación lista'),
    ).toBeVisible();
    const confirmar = await fila('Llegan', '202 · Reserva 1002');
    expect(confirmar.getByText('Confirma la salida')).toBeVisible();
    expect(confirmar.getByText(/hoy sale otro huésped/)).toBeVisible();
    expect(
      (await fila('Salen', `202 · ${SALE.huesped}`)).getByText(/Hoy llega otro huésped/),
    ).toBeVisible();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
  });

  it('en el celular, una lista a la vez, y queda en la dirección', async () => {
    const { enrutador } = abrir();
    expect(await lista('Llegan')).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Salen' })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Salen 1' }));
    expect(await lista('Salen')).toBeVisible();
    expect(enrutador.state.location.search).toEqual({ ver: 'salen' });
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
  });

  it('de la cuenta se vuelve a la misma lista', async () => {
    const { enrutador } = abrir({}, HOTEL, '/llegadas?ver=salen');
    await userEvent.click(await screen.findByRole('link', { name: /Ver la cuenta/ }));
    expect(enrutador.state.location.pathname).toBe(`/reservas/${SALE.reservaId}/cuenta`);
    await userEvent.click(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Llegadas' }),
    );
    expect(enrutador.state.location.href).toBe('/llegadas?ver=salen');
  });

  it('la que está por limpiar lleva a Limpieza y la que no sirve, a darle otra', async () => {
    const { enrutador } = abrir();
    const sucia = await fila('Llegan', '203 · Reserva 1003');
    expect(sucia.getByRole('link', { name: 'Ver en Limpieza la 203' })).toBeVisible();
    expect(sucia.queryByRole('link', { name: /Cambiar habitación/ })).toBeNull();
    const cerrada = await fila('Llegan', '204 · Reserva 1004');
    await userEvent.click(cerrada.getByRole('link', { name: /Cambiar habitación/ }));
    expect(enrutador.state.location.pathname).toBe('/calendario');
    expect(enrutador.state.location.state.buscada).toMatchObject({ que: 'reserva', id: '1004' });
  });

  it('quien no atiende cuentas ni limpieza no ve esos enlaces', async () => {
    renderizarApp('/llegadas', conCalendario(HOTEL));
    await lista('Llegan');
    expect(screen.queryByRole('link', { name: /Ver la cuenta/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Ver en Limpieza/ })).toBeNull();
  });

  it('dice si la habitación no es del tipo que se vendió', async () => {
    abrir();
    const ficha = await fila('Llegan', '201 · Luz Marina Pérez');
    expect(ficha.getByText('Doble · Reserva 1001 · 2 personas')).toBeVisible();
    expect(ficha.getByText('Reservó Familiar y le asignaron Doble.')).toBeVisible();
  });
});

describe('llegadas: sin nada, fallas y cambio de día', () => {
  it('sin nadie, lo dice y ofrece el calendario', async () => {
    abrir({}, [{ ...HOTEL[0], estadias: [] }]);
    expect(await screen.findByText('Hoy no hay llegadas ni salidas')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver el calendario' })).toBeVisible();
  });

  it('una lista vacía lo dice; todas listas, también', async () => {
    abrir({}, [{ ...HOTEL[0], estadias: [LLEGA] }]);
    expect(await screen.findByText('La habitación está lista.')).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Salen 0' }));
    expect(screen.getByText('Hoy no sale nadie.')).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Llegaban ayer 0' }));
    expect(screen.getByText('Ayer no llegaba nadie.')).toBeVisible();
  });

  it('sin habitaciones, dice para qué servirá', async () => {
    abrir({}, []);
    expect(await screen.findByText(/Aún no hay habitaciones/)).toBeVisible();
  });

  it('sin respuesta se reintenta; sin permiso, no queda nada a la vista', async () => {
    let falla: 500 | 403 | null = 500;
    abrir({ [CALENDARIO]: (...a) => (falla ? error(falla) : calendarioDe(HOTEL)(...a)) });
    expect(await screen.findByText('No pudimos cargar las llegadas y salidas')).toBeVisible();
    falla = null;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await lista('Llegan')).toBeVisible();
    falla = 500;
    globalThis.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(/No se pudo actualizar\. Ves lo de/)).toBeVisible();
    expect(screen.getByText('201 · Luz Marina Pérez')).toBeVisible();
    falla = 403;
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByText(/Tu rol ya no ve las reservas/)).toBeVisible();
    expect(screen.queryByText('201 · Luz Marina Pérez')).toBeNull();
  });

  it('si cambia el día con la pantalla abierta, manda el que dice la API', async () => {
    let hoy = dia(0);
    abrir({
      [CALENDARIO]: (...a) => {
        return exito({ ...calendarioDe(HOTEL)(...a).valor, hoy });
      },
    });
    expect(await screen.findByRole('heading', { name: 'Llegan 4' })).toBeVisible();
    hoy = dia(1);
    globalThis.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Llegaban ayer 4' })).toBeVisible();
    });
    expect(screen.getByText('Hoy no llega nadie.')).toBeVisible();
    expect(DE_AYER.entrada).toBe(dia(-1));
  });
});

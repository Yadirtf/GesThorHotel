import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, renderizarApp, SIN_SESION, type Manejadores } from './app-falsa';
import { accesoAdminDosSedes, accesoDueno, accesoRecepcion } from './datos-equipo';

const con = (acceso: object): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () => exito(acceso),
  'GET /api/v1/equipo': () => exito({ miembros: [], invitaciones: [], mas: false }),
});
const abrirMenu = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Menú' }));
  return screen.getByRole('dialog', { name: 'Menú' });
};

describe('Menú (#68)', () => {
  it('en el celular se abre, lleva a la pantalla, se cierra y deja el foco en el contenido', async () => {
    const { enrutador } = renderizarApp('/', con(accesoDueno));
    await screen.findByRole('link', { name: 'Invitar a alguien' }, { timeout: 5000 });
    const hoja = await abrirMenu();
    expect(within(hoja).getByRole('link', { name: 'Inicio' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await userEvent.click(within(hoja).getByRole('link', { name: 'Equipo' }));
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/equipo');
    });
    expect(screen.queryByRole('dialog', { name: 'Menú' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('main')).toHaveFocus();
    });
    expect(screen.getByRole('link', { name: 'Equipo' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current');
  });

  it('el modo elegido en la hoja sigue puesto al volver a abrirla', async () => {
    renderizarApp('/', con(accesoDueno));
    await userEvent.click(within(await abrirMenu()).getByRole('button', { name: 'Modo guiado' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }),
    );
    expect(document.documentElement.dataset['densidad']).toBe('guiada');
    expect(within(await abrirMenu()).getByRole('button', { name: 'Modo guiado' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('un rol sin pantallas aún lo dice, y no ve un menú vacío al lado', async () => {
    renderizarApp('/', con(accesoRecepcion));
    expect(
      await screen.findByText('Por ahora no hay opciones para Recepción en Centro.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    const hoja = await abrirMenu();
    expect(within(hoja).getByRole('button', { name: 'Salir' })).toBeInTheDocument();
  });

  it('con varias sedes invita a elegir, y el menú cambia con la sede', async () => {
    renderizarApp('/', con(accesoAdminDosSedes));
    await userEvent.click(await screen.findByRole('link', { name: 'Elegir sede' }));
    await userEvent.click(await screen.findByRole('button', { name: /Centro/ }));
    expect(await screen.findByRole('link', { name: 'Equipo' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Cambiar de sede/ }));
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /Playa/ }));
    expect(
      await screen.findByText('Por ahora no hay opciones para Recepción en Playa.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Equipo' })).not.toBeInTheDocument();
  });

  it('si no se pudo saber qué puede hacer, lo dice y deja reintentar', async () => {
    let falla = true;
    renderizarApp('/', {
      ...con(accesoDueno),
      'GET /api/v1/mi-acceso': () => (falla ? error(500) : exito(accesoDueno)),
    });
    expect(await screen.findByText('No pudimos cargar tus sedes')).toBeInTheDocument();
    const hoja = await abrirMenu();
    expect(within(hoja).getByText('No pudimos cargar tu menú')).toBeInTheDocument();
    falla = false;
    await userEvent.click(within(hoja).getByRole('button', { name: 'Reintentar' }));
    expect(await within(hoja).findByRole('link', { name: 'Equipo' })).toBeInTheDocument();
  });

  it.each(['/', '/entrar', '/registro'])('sin sesión no hay menú en %s', async (ruta) => {
    renderizarApp(ruta, SIN_SESION);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Menú' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});

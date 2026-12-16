import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, renderizarApp } from './app-falsa';
import {
  accesoAdminDosSedes,
  accesoDueno,
  accesoRecepcion,
  enlace,
  equipo,
  INVITACION,
  pendientes,
  SEDE_A,
  vencida,
} from './datos-equipo';

const API_DUENO = {
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () => exito(accesoDueno),
  'GET /api/v1/equipo': () => exito(equipo),
  'GET /api/v1/equipo/invitaciones': () => exito(pendientes),
  'POST /api/v1/equipo/invitaciones/{invitacionId}/anular': () => exito(undefined),
  'POST /api/v1/equipo/invitaciones/{invitacionId}/reenviar': () => exito(enlace),
};

describe('Tu equipo', () => {
  it('lista personas e invitaciones, marca quién eres y no te deja gestionarte', async () => {
    const { llamadas } = renderizarApp('/equipo', API_DUENO);
    expect(await screen.findByRole('heading', { name: 'Tu equipo' })).toBeInTheDocument();
    const personas = await screen.findByRole('list', { name: 'Personas del equipo' });
    const filas = within(personas).getAllByRole('listitem');
    expect(filas.map((f) => within(f).getByText(/Gómez|Pérez|Ruiz/).textContent)).toEqual([
      'Ana Gómez',
      'Luis Pérez',
      'Marta Ruiz',
    ]);
    const [yo, luis, marta] = filas.map((f) => within(f));
    expect(yo?.getByText('Tú')).toBeInTheDocument();
    expect(yo?.queryByRole('link')).not.toBeInTheDocument();
    expect(luis?.getByText('Centro · Recepción')).toBeInTheDocument();
    expect(marta?.getByText('Dado de baja')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gestionar a Luis Pérez' })).toBeInTheDocument();
    expect(screen.getByText('Usuario: rosa.centro')).toBeInTheDocument();
    // Toda petición del equipo sale con la sede en la que trabaja.
    expect(llamadas.filter((l) => l.clave.includes('equipo')).every((l) => l.sede === SEDE_A)).toBe(
      true,
    );
  });

  it('una invitación vencida dice cuándo se retira sola', async () => {
    renderizarApp('/equipo', {
      ...API_DUENO,
      'GET /api/v1/equipo/invitaciones': () =>
        exito({ invitaciones: [...pendientes.invitaciones, vencida] }),
    });
    expect(
      await screen.findByText(/Se retira el .*31.* si no generas un enlace nuevo/),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Se retira el/)).toHaveLength(1);
  });

  it('anular pide confirmación y llama a la API con esa invitación', async () => {
    const { de } = renderizarApp('/equipo', API_DUENO);
    const usuario = userEvent.setup();
    await usuario.click(
      await screen.findByRole('button', { name: 'Anular la invitación de Rosa Díaz' }),
    );
    const dialogo = screen.getByRole('dialog', { name: '¿Anular la invitación de Rosa Díaz?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Anular invitación' }));
    await waitFor(() => {
      expect(de('POST /api/v1/equipo/invitaciones/{invitacionId}/anular')).toHaveLength(1);
    });
    expect(de('POST /api/v1/equipo/invitaciones/{invitacionId}/anular')[0]?.parametros).toEqual({
      invitacionId: INVITACION,
    });
  });

  it('generar un enlace nuevo lo muestra listo para WhatsApp', async () => {
    renderizarApp('/equipo', API_DUENO);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Generar enlace nuevo' }));
    // El enlace aún sirve: pide confirmación antes de invalidarlo.
    const confirmar = screen.getByRole('dialog', {
      name: '¿Generar un enlace nuevo para Rosa Díaz?',
    });
    await usuario.click(within(confirmar).getByRole('button', { name: 'Generar enlace nuevo' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Enlace nuevo para Rosa Díaz' });
    const whatsapp = within(dialogo).getByRole('link', { name: 'Enviar por WhatsApp' });
    const texto = decodeURIComponent(whatsapp.getAttribute('href') ?? '');
    expect(texto).toContain('Hola Rosa');
    expect(texto).toContain('rosa.centro');
    expect(texto).toContain(`/invitacion#${enlace.token}`);
  });

  it('si la API dice que no tiene permiso, lo explica sin códigos', async () => {
    renderizarApp('/equipo', {
      ...CON_SESION,
      'GET /api/v1/mi-acceso': () => exito(accesoRecepcion),
      'GET /api/v1/equipo': () => error(403, 'acceso.denegado'),
    });
    expect(
      await screen.findByText('Esta sección es de quien administra el equipo'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Invitar/ })).not.toBeInTheDocument();
  });

  it('con varias sedes y ninguna elegida, pregunta en cuál trabaja y vuelve', async () => {
    const { de } = renderizarApp('/equipo', {
      ...CON_SESION,
      'GET /api/v1/mi-acceso': () => exito(accesoAdminDosSedes),
      'GET /api/v1/equipo': () => exito(equipo),
      'GET /api/v1/equipo/invitaciones': () => exito({ invitaciones: [] }),
    });
    expect(
      await screen.findByRole('heading', { name: '¿En qué sede trabajas hoy?' }),
    ).toBeInTheDocument();
    expect(de('GET /api/v1/equipo')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: /Centro/ }));
    expect(await screen.findByRole('heading', { name: 'Tu equipo' })).toBeInTheDocument();
    await waitFor(() => {
      expect(de('GET /api/v1/equipo')[0]?.sede).toBe(accesoAdminDosSedes.sedes[0]?.sedeId);
    });
    expect(
      screen.getByRole('button', { name: 'Cambiar de sede. Sede actual: Centro' }),
    ).toBeInTheDocument();
    expect(globalThis.localStorage.getItem(`gesthor.sede.${accesoAdminDosSedes.miembroId}`)).toBe(
      SEDE_A,
    );
  });
});

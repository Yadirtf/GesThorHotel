import { exito } from '@gesthor/dominio';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { error, type Manejadores, PERFIL, renderizarApp, SIN_SESION } from './app-falsa';
import { SEDE_A, SEDE_B } from './datos-equipo';
import { BASE, CON_OFERTA } from './datos-oferta';
import { COMO_OPERADOR, CREAR, duenoDe, orden, VER } from './datos-pago';

const DOS_SEDES: Manejadores = {
  ...COMO_OPERADOR,
  ...CON_OFERTA,
  'GET /api/v1/mi-acceso': () => exito(duenoDe('Playa', 'Centro')),
};

describe('de qué sede es cada fila (#82)', () => {
  it('empieza con todas por su nombre, y elegir dónde trabajar no las olvida', async () => {
    const app = renderizarApp('/arma-tu-plan', {
      ...DOS_SEDES,
      [CREAR]: () => exito(orden()),
      [VER]: () => exito(orden()),
    });
    await userEvent.type(await screen.findByLabelText('Habitaciones de Playa'), '20');
    await userEvent.type(screen.getByLabelText('Habitaciones de Centro'), '8');
    expect(screen.queryByRole('combobox', { name: 'Sede 1' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Agregar otra sede|Quitar sede/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Sedes' })).toHaveAttribute('href', '/sedes');
    // La API pide saber en qué sede se trabaja.
    await userEvent.click(await screen.findByRole('link', { name: 'Elegir sede para pagar' }));
    await userEvent.click(await screen.findByRole('button', { name: /Playa/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Probar el pago' }));
    await waitFor(() => {
      expect(app.de(CREAR)[0]?.cuerpo).toMatchObject({
        sedes: [
          { sedeId: SEDE_A, habitaciones: 20 },
          { sedeId: SEDE_B, habitaciones: 8 },
        ],
      });
    });
  }, 15_000);

  it('en un enlace no viene de qué sede es cada fila: se elige, y cambiarla las intercambia', async () => {
    renderizarApp('/arma-tu-plan?plan=20,8', DOS_SEDES);
    const primera = await screen.findByRole('combobox', { name: 'Sede 1' });
    expect(screen.getByText('Elige la sede de cada fila para poder pagar.')).toBeVisible();
    await userEvent.selectOptions(primera, 'Playa');
    expect(screen.getByRole('combobox', { name: 'Sede 2' })).toHaveDisplayValue('Centro');
    await userEvent.selectOptions(primera, 'Centro');
    expect(screen.getByText('La sede 1 ahora es Centro. La sede 2 ahora es Playa.')).toBeVisible();
    expect(
      (await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } }))
        .violations,
    ).toEqual([]);
  });

  it('si faltan o sobran sedes, lo dice y no deja pagar', async () => {
    renderizarApp('/arma-tu-plan?plan=20,8,5', DOS_SEDES);
    expect(await screen.findByText(/^Tu hotel tiene 2 sedes activas y aquí hay 3/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar sede 3' }));
    expect(screen.queryByRole('button', { name: /^Quitar sede/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Probar el pago' })).toBeNull();
  });

  it('un enlace con menos sedes pide agregar la que falta', async () => {
    renderizarApp('/arma-tu-plan?plan=20', DOS_SEDES);
    expect(
      await screen.findByText(
        'Tu hotel tiene 2 sedes activas y aquí hay 1. Agrega la que falta: se paga por todas.',
      ),
    ).toBeVisible();
  });

  it('si las sedes cambiaron mientras tanto, las trae', async () => {
    let nombres = ['Playa'];
    const app = renderizarApp('/arma-tu-plan?plan=20', {
      ...DOS_SEDES,
      'GET /api/v1/mi-acceso': () => exito(duenoDe(...nombres)),
      [CREAR]: () => error(409, 'orden.sedes_distintas'),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Probar el pago' }));
    await screen.findByText('Tus sedes cambiaron');
    nombres = ['Playa', 'Centro'];
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar mis sedes' }));
    expect(await screen.findByRole('combobox', { name: 'Sede 1' })).toBeVisible();
    expect(app.de(CREAR)).toHaveLength(1);
  });
});

describe('sin cuenta, el plan no se pierde', () => {
  it('de armarlo a crear la cuenta, entrar y seguir', async () => {
    let dentro = false;
    const { enrutador } = renderizarApp(`/arma-tu-plan?con=${BASE}&plan=20`, {
      ...SIN_SESION,
      ...CON_OFERTA,
      'POST /api/v1/sesion': () => {
        dentro = true;
        return exito({
          estado: 'abierta',
          tokenAcceso: 't',
          venceEn: new Date(Date.now() + 600_000).toISOString(),
        });
      },
      'GET /api/v1/sesion/yo': () => (dentro ? exito({ ...PERFIL, operador: true }) : error(401)),
      'GET /api/v1/mi-acceso': () => exito(duenoDe('Centro')),
    });
    await userEvent.click(await screen.findByRole('link', { name: 'Crear mi cuenta gratis' }));
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/registro');
    });
    // Ya tenía cuenta: cambia de idea y entra desde arriba.
    const entrar = await screen.findAllByRole('link', { name: /^Entrar/ });
    await userEvent.click(entrar[0] as HTMLElement);
    await userEvent.type(await screen.findByLabelText(/correo/i), 'ana@hotel.co');
    await userEvent.type(screen.getByLabelText(/^contraseña/i), 'una clave larga de prueba');
    await userEvent.click(screen.getByRole('button', { name: /^entrar/i }));
    expect(await screen.findByLabelText('Habitaciones')).toHaveValue('20');
    expect(await screen.findByRole('button', { name: 'Probar el pago' })).toBeVisible();
  }, 15_000);
});

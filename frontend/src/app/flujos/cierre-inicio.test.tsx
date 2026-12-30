import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, type Manejadores, PERFIL } from './app-falsa';
import { abrirCierre, AL_DIA, cierreDe, ponerHora, VER } from './datos-cierre';
import { acceso } from './datos-huespedes';

beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const enInicio = (cierre: object, cambio: Manejadores = {}) => abrirCierre(cierre, cambio, [], '/');

describe('el cierre del día en Inicio (#109)', () => {
  it('dice qué día falta, o cuántos', async () => {
    enInicio(cierreDe());
    expect(await screen.findByText('Falta cerrar el martes 29 de diciembre.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Cerrar el día' })).toBeVisible();
    cleanup();
    enInicio(cierreDe({ porCerrar: { desde: '2026-12-26', hasta: '2026-12-29' } }));
    expect(await screen.findByText('Faltan 4 días por cerrar.')).toBeVisible();
  });

  it.each([
    ['nunca ha cerrado', cierreDe({ ultimoCerrado: null }), {}],
    ['está al día', AL_DIA, {}],
    ['no se pudo leer', cierreDe(), { [VER]: () => error(500) }],
  ])('no estorba si %s', async (_, cierre, cambio) => {
    const { de } = enInicio(cierre, cambio);
    await waitFor(() => {
      expect(de(VER).length).toBeGreaterThan(0);
    });
    await screen.findByText(/¿Qué vas a hacer en/);
    expect(screen.queryByText(/por cerrar|Falta cerrar/)).toBeNull();
  });

  it.each([
    ['con PIN', { 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) }],
    ['sin permiso', { 'GET /api/v1/mi-acceso': () => exito(acceso('huespedes.gestionar')) }],
  ])('%s ni se pregunta', async (_, cambio) => {
    const { de } = enInicio(cierreDe(), cambio);
    await screen.findByText(/¿Qué vas a hacer en/);
    expect(de(VER)).toHaveLength(0);
  });
});

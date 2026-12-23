import { exito } from '@gesthor/dominio';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CON_SESION, error, type Manejadores, renderizarApp } from './app-falsa';
import { ANA, SEDE_A, SEDE_B } from './datos-equipo';

/** El aviso al dueño de que una prueba o un regalo termina (#74). */
const AVISOS = 'GET /api/v1/avisos-de-modulos';
const con = (
  avisos: Manejadores[string],
  { sedes = 1, permisos = ['suscripcion.ver'] } = {},
): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () =>
    exito({
      miembroId: ANA,
      esDueno: true,
      sedes: [
        { sedeId: SEDE_A, nombre: 'Centro', rol: 'dueno', permisos },
        { sedeId: SEDE_B, nombre: 'Playa', rol: 'dueno', permisos },
      ].slice(0, sedes),
    }),
  [AVISOS]: avisos,
});
const aviso = (cambios: object = {}) => ({
  sedeId: SEDE_A,
  modulo: 'lavanderia',
  origen: 'prueba',
  tipo: 'por-vencer',
  venceEn: '2026-12-29T05:00:00.000Z',
  ...cambios,
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T15:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Aviso en Inicio', () => {
  it.each([
    [{}, 'Tu prueba de Lavandería termina el 28 de diciembre'],
    [{ venceEn: '2026-12-24T05:00:00.000Z' }, 'Tu prueba de Lavandería termina hoy'],
    [
      { origen: 'regalo', tipo: 'vencido', venceEn: '2026-12-21T05:00:00.000Z' },
      'Tu regalo de Lavandería terminó el 20 de diciembre',
    ],
  ])('%j', async (cambios, texto) => {
    renderizarApp(
      '/',
      con(() => exito({ avisos: [aviso(cambios)] })),
    );
    expect(await screen.findByText(texto)).toBeInTheDocument();
  });

  it('con varios, un solo aviso; con varias sedes dice en cuál', async () => {
    const varios = [aviso(), aviso({ sedeId: SEDE_B, modulo: 'servicios' })];
    renderizarApp(
      '/sede',
      con(() => exito({ avisos: varios }), { sedes: 2 }),
    );
    await userEvent.click(await screen.findByRole('button', { name: /Centro/ }));
    const lista = await screen.findByText(
      'Tu prueba de Lavandería en Centro termina el 28 de diciembre',
    );
    expect(lista.closest('ul')?.children).toHaveLength(2);
    expect(screen.getByText('Tus módulos de prueba y de regalo')).toBeInTheDocument();
  });

  it('a quien no es dueño no se le pregunta', async () => {
    const { de } = renderizarApp(
      '/',
      con(() => exito({ avisos: [aviso()] }), { permisos: ['tarifas.gestionar'] }),
    );
    await screen.findByText(/¿Qué vas a hacer/);
    expect(de(AVISOS)).toHaveLength(0);
  });

  it('si no se pudo consultar, Inicio sigue igual', async () => {
    renderizarApp(
      '/',
      con(() => error(500), { permisos: ['suscripcion.ver', 'tarifas.gestionar'] }),
    );
    expect(await screen.findByText(/¿Qué vas a hacer/)).toBeInTheDocument();
    expect(screen.queryByText(/Lavandería/)).not.toBeInTheDocument();
  });
});

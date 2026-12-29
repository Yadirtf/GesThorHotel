import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { ANA } from './datos-equipo';
import { hotelConReparto, MIAS } from './datos-reparto';
import { listaGuardada } from './datos-sin-senal';

// Un hotel que pierde y recupera la señal, para los flujos de abrir la app sin ella (solo pruebas).
export const ACCESO = 'GET /api/v1/mi-acceso';
export const RENOVAR = 'POST /api/v1/sesion/renovar';
const hoy = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);

/** Ana con su lista de hoy; `red.hay` apaga toda la API. */
export function hotel() {
  const base = hotelConReparto({}, ['limpieza.propias']);
  for (const numero of ['101', '204']) base.duenas[numero] = ANA;
  const red = { hay: true };
  const deHoy: Manejadores = {
    ...base.manejadores,
    [MIAS]: async (...datos) => {
      const r = await base.manejadores[MIAS]?.(...datos);
      return r?.ok ? exito({ ...(r.valor as object), fecha: hoy() }) : error(404);
    },
  };
  const manejadores: Manejadores = Object.fromEntries(
    Object.entries(deHoy).map(([clave, responder]) => [
      clave,
      (...datos: Parameters<typeof responder>) =>
        red.hay ? responder(...datos) : fallo({ tipo: 'red' }),
    ]),
  );
  return { ...base, manejadores, red };
}
export const volver = () => {
  act(() => {
    window.dispatchEvent(new Event('online'));
  });
};

/** Abre con señal, deja la lista guardada y cierra la app sin salir. */
export async function conListaGuardada() {
  const h = hotel();
  renderizarApp('/limpieza', h.manejadores);
  await screen.findByRole('heading', { name: 'Te faltan 2 de 2' });
  await waitFor(async () => {
    expect(await listaGuardada()).toBeDefined();
  });
  cleanup();
  return h;
}

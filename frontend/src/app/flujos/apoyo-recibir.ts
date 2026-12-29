import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { type error, type Manejadores, renderizarApp } from './app-falsa';
import { conRecibir, HOTEL, RECIBIR, RECIBIR_YA } from './datos-recibir';

// Apoyo de los flujos de recibir sin reserva (solo pruebas).
export const boton = (name: string | RegExp) => screen.findByRole('button', { name });
export const HACER = 'Hacer check‑in en la 203';

/** Responde en orden; al terminarse, como la API de verdad. */
export function enOrden(...respuestas: (() => ReturnType<typeof error>)[]): Manejadores {
  const normal = conRecibir()[RECIBIR_YA];
  return {
    [RECIBIR_YA]: (cuerpo, p, c) => {
      const siguiente = respuestas.shift();
      if (siguiente) return siguiente();
      if (!normal) throw new Error('Falta el manejador');
      return normal(cuerpo, p, c);
    },
  };
}
export const sinSenal = () => fallo({ tipo: 'red' as const });

export async function llenar(extra: Manejadores = {}, conReloj = false) {
  const usuario = conReloj
    ? userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) })
    : userEvent.setup();
  const app = renderizarApp(RECIBIR, conRecibir(HOTEL, extra));
  await usuario.click(await screen.findByRole('radio', { name: /^203/ }));
  await usuario.click(await boton('Seguir sin sus datos'));
  return { ...app, usuario };
}

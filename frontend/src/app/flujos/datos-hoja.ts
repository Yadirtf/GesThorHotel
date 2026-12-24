import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { dia } from './datos-calendario';
import { conCheckIn, LLEGADA, llegadaDe, preparada, RUTA } from './datos-check-in';
import { ABIERTA, AUTORIZACION, FICHA, luz } from './datos-huespedes';

// La hoja de llegada en los flujos (solo pruebas).
export const HOJA = 'GET /api/v1/reservas/{reservaId}/llegada/hoja';
export const FIRMAR = 'PUT /api/v1/reservas/{reservaId}/llegada/firma';
export const VER = 'POST /api/v1/reservas/{reservaId}/llegada/firma/ver';
export const HUELLA = 'a'.repeat(64);
export const EN = '2026-12-22T20:05:00.000Z';

export const hojaDe = (cambio: object = {}) => ({
  ...{ version: '2026-12-25', sede: 'Hotel Centro', huesped: 'Luz Marina Pérez' },
  ...{ habitacion: '201', llegada: dia(0), salida: dia(2) },
  ...{ texto: 'Confirmo que llegué. Firmar es voluntario.', ...cambio },
});
const SIN = { porFirmar: null, impide: null, firmada: null };
export const estadoDe = (cambio: object = {}) => ({
  ...{ llegadaId: LLEGADA, ...SIN, porFirmar: { hoja: hojaDe(), huella: HUELLA } },
  ...cambio,
});
export const impedida = (impide: string) => estadoDe({ porFirmar: null, impide });
export const firmada = (seVe = true) => estadoDe({ porFirmar: null, firmada: { en: EN, seVe } });

/** Ya alojado, con su hoja. Firmarla se ve al volver a leer. */
export function abrirHoja(
  inicial: object = estadoDe(),
  extra: Manejadores = {},
  reserva: object = {},
) {
  let hoy = inicial;
  return renderizarApp(RUTA, {
    ...conCheckIn(preparada({ llegada: llegadaDe(), ...reserva })),
    [HOJA]: () => exito(hoy),
    [FIRMAR]: () => {
      hoy = firmada();
      return exito({ en: EN });
    },
    [AUTORIZACION]: () => exito(ABIERTA),
    [FICHA]: () => exito(luz),
    ...extra,
  });
}

/** jsdom no mide: el recuadro es de 1000 por 500 desde la esquina, igual que el dibujo. */
export function medirRecuadro() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 1000, 500),
  );
  Element.prototype.setPointerCapture = vi.fn();
}
export const recuadro = () => screen.findByRole('img', { name: /^Firme aquí/ });
const en = (clientX: number, clientY: number, pointerId = 1) => ({
  ...{ clientX, clientY, pointerId, button: 0, bubbles: true },
});
export const apoyar = (donde: Element, x: number, y: number, dedo = 1) =>
  fireEvent.pointerDown(donde, en(x, y, dedo));
export const mover = (donde: Element, x: number, y: number, dedo = 1) =>
  fireEvent.pointerMove(donde, en(x, y, dedo));
export const soltar = (donde: Element, dedo = 1) => fireEvent.pointerUp(donde, en(0, 0, dedo));

/** Una línea de diez puntos. */
export const TRAZO = Array.from({ length: 10 }, (_, i) => [100 + i * 20, 200 + i]).flat();
export async function dibujar() {
  const donde = await recuadro();
  apoyar(donde, 100, 200);
  for (let i = 1; i < 10; i++) mover(donde, 100 + i * 20, 200 + i);
  soltar(donde);
  return donde;
}

export const boton = (name: string | RegExp) => screen.findByRole('button', { name });
export const tocar = async (name: string | RegExp) => userEvent.click(await boton(name));
export const pantalla = () => screen.findByRole('dialog', { name: 'Hoja de llegada' });
export const trazos = () => document.querySelectorAll('dialog svg[role=img] path').length - 1;
export const SIN_RED = () => fallo({ tipo: 'red' } as const);
/** Devolver el equipo no vale con un doble toque. */
export const devolver = async () => {
  await new Promise((r) => setTimeout(r, 1050));
  await tocar('Volver a recepción');
};
/** React Query escucha en la ventana. */
export const volverALaPestana = () =>
  fireEvent(document, new Event('visibilitychange', { bubbles: true }));

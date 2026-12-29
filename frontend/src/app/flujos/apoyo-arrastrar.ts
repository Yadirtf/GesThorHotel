import { cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

import { conAncho } from './datos-calendario';

/** Arrastrar en el calendario (#85, #103). */
// jsdom no mide: cada fila va una debajo de otra, de 50 px, y sus 14 días ocupan 1.400 px desde el 100.
const ALTO = 50;
const DIA = 100;
export const filas = () => [...document.querySelectorAll<HTMLElement>('[data-dias]')];
export const yDe = (fila: number) => fila * ALTO + ALTO / 2;

/** Una pantalla ancha con filas que se pueden medir. */
export function conCuadriculaMedida() {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', conAncho(90));
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const fila = filas().indexOf(this.closest<HTMLElement>('[data-dias]') ?? this);
      return fila < 0 ? new DOMRect(0, 0, 1_500, 600) : new DOMRect(100, fila * ALTO, 1_400, ALTO);
    });
    document.elementFromPoint = (_x, y) => filas()[Math.floor(y / ALTO)] ?? null;
    HTMLElement.prototype.setPointerCapture = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
}

export const con = (clientX: number, y: number, extra = {}) => ({
  ...{
    clientX,
    clientY: y,
    pointerId: 1,
    button: 0,
    pointerType: 'mouse',
    bubbles: true,
    ...extra,
  },
});
/** Toma la barra por el centro y la lleva sin soltarla. */
export function llevar(
  barra: HTMLElement,
  { fila, dias = 0, desde = 800 }: { fila: number; dias?: number; desde?: number },
) {
  fireEvent.pointerDown(barra, con(desde, yDe(0)));
  fireEvent.pointerMove(barra, con(desde + dias * DIA, yDe(fila)));
}
export const soltar = (barra: HTMLElement) => {
  fireEvent.pointerUp(barra, con(0, 0));
  fireEvent.click(barra, { detail: 1 });
};
export const sombra = () => document.querySelector<HTMLElement>('[data-sombra]');

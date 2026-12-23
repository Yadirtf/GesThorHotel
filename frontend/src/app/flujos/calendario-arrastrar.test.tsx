import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { type Manejadores, error, renderizarApp } from './app-falsa';
import { CAMBIAR, COTIZAR_CAMBIO, cotizado, guardar, HOTEL, tocar } from './apoyo-mover';
import { conAncho, conCalendario, dia, estadiaDe, H202, habitacionDe } from './datos-calendario';
import { reservaDe } from './datos-reservas';

// jsdom no mide: cada fila va una debajo de otra, de 50 px, y sus 14 días ocupan 1.400 px desde el 100.
const ALTO = 50;
const DIA = 100;
const filas = () => [...document.querySelectorAll<HTMLElement>('[data-dias]')];
const yDe = (fila: number) => fila * ALTO + ALTO / 2;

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

async function abrir(extra: Manejadores = {}, hotel: readonly object[] = HOTEL) {
  const app = renderizarApp('/calendario', {
    ...conCalendario(hotel),
    [COTIZAR_CAMBIO]: () => exito(cotizado()),
    [CAMBIAR]: () => exito(reservaDe({ total: '360000.00' })),
    ...extra,
  });
  return { ...app, barra: await screen.findByRole('button', { name: /^Luz Marina Pérez/ }) };
}
const con = (clientX: number, y: number, extra = {}) => ({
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
function llevar(
  barra: HTMLElement,
  { fila, dias = 0, desde = 800 }: { fila: number; dias?: number; desde?: number },
) {
  fireEvent.pointerDown(barra, con(desde, yDe(0)));
  fireEvent.pointerMove(barra, con(desde + dias * DIA, yDe(fila)));
}
const soltar = (barra: HTMLElement) => {
  fireEvent.pointerUp(barra, con(0, 0));
  fireEvent.click(barra, { detail: 1 });
};
const sombra = () => document.querySelector<HTMLElement>('[data-sombra]');

describe('arrastrar una reserva', () => {
  it('a otra habitación del mismo tipo queda de una vez y se puede deshacer', async () => {
    const { barra, de } = await abrir();
    llevar(barra, { fila: 1 });
    expect(sombra()).toHaveTextContent('202');
    expect(sombra()?.dataset['sombra']).toBe('libre');
    soltar(barra);
    expect(await screen.findByText('Luz Marina Pérez pasó de la 201 a la 202')).toBeVisible();
    expect(de(COTIZAR_CAMBIO)).toEqual([]);
    expect(de(CAMBIAR)[0]?.cuerpo).toEqual({
      ...{ habitacionId: H202, entrada: dia(1), salida: dia(3) },
      ...{ versionVista: 4, totalVisto: null },
    });
    expect(sombra()).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByText('Listo: Luz Marina Pérez vuelve a la 201')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByText(/vuelve a la 201/)).toBeNull();
  });

  it('a otros días pregunta antes, con lo elegido puesto y el total', async () => {
    const { barra, de } = await abrir({
      [COTIZAR_CAMBIO]: () => exito(cotizado({ total: '540000.00' })),
    });
    llevar(barra, { fila: 0, dias: 2 });
    soltar(barra);
    await screen.findByRole('dialog', { name: 'Cambiar la reserva 1042' });
    expect(screen.getByLabelText('Entrada')).toHaveValue(dia(3));
    expect(screen.getByLabelText('Salida')).toHaveValue(dia(5));
    expect(de(CAMBIAR)).toEqual([]);
    await tocar(await guardar());
    expect(de(CAMBIAR)[0]?.cuerpo).toMatchObject({ entrada: dia(3), totalVisto: '540000.00' });
  });

  it('a otro tipo también pregunta, y de un borde solo cambia ese día', async () => {
    const { barra } = await abrir();
    llevar(barra, { fila: 2 });
    soltar(barra);
    await screen.findByRole('dialog', { name: 'Cambiar la reserva 1042' });
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    // Del borde derecho, aunque el puntero baje a otra fila.
    llevar(barra, { fila: 1, dias: 1, desde: 1_495 });
    expect(sombra()).toHaveTextContent('201');
    soltar(barra);
    await screen.findByRole('dialog', { name: 'Cambiar la reserva 1042' });
    expect(screen.getByLabelText('Entrada')).toHaveValue(dia(1));
    expect(screen.getByLabelText('Salida')).toHaveValue(dia(4));
  });

  it('donde no se puede lo dice mientras se lleva, y al soltar no cambia nada', async () => {
    const otra = estadiaDe({
      ...{ reservaId: '40000000-0000-4000-8000-000000000002', numero: 1043, huesped: 'Otra' },
      ...{ entrada: dia(2), salida: dia(4) },
    });
    const { barra, de } = await abrir({}, [HOTEL[0] ?? {}, habitacionDe('202', [otra])]);
    llevar(barra, { fila: 1 });
    expect(sombra()?.dataset['sombra']).toBe('ocupada');
    expect(sombra()).toHaveTextContent('202: ocupada');
    soltar(barra);
    expect(sombra()).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(de(CAMBIAR)).toEqual([]);
  });

  it('Escape, un temblor de la mano y el dedo no mueven nada', async () => {
    const { barra, de } = await abrir();
    llevar(barra, { fila: 1 });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sombra()).toBeNull();
    soltar(barra);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.pointerDown(barra, con(800, 25, { pointerType: 'touch' }));
    fireEvent.pointerMove(barra, con(800, yDe(1), { pointerType: 'touch' }));
    expect(sombra()).toBeNull();

    fireEvent.pointerDown(barra, con(800, 25));
    fireEvent.pointerMove(barra, con(803, 27));
    soltar(barra);
    // Fue un toque: abre la reserva.
    expect(await screen.findByRole('dialog', { name: 'Luz Marina Pérez' })).toBeVisible();
    expect(de(CAMBIAR)).toEqual([]);
  });

  it('si otra persona la ocupó en ese momento, se abre la pregunta con el motivo', async () => {
    const { barra } = await abrir({ [CAMBIAR]: () => error(409, 'reserva.habitacion_ocupada') });
    llevar(barra, { fila: 1 });
    soltar(barra);
    await screen.findByRole('dialog', { name: 'Cambiar la reserva 1042' });
    await waitFor(() => {
      expect(screen.getByLabelText('Habitación')).toHaveValue(H202);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/ocup/i);
  });

  it('fuera de la cuadrícula se suelta sin cambiar nada', async () => {
    const { barra, de } = await abrir();
    llevar(barra, { fila: 1 });
    fireEvent.pointerMove(barra, con(800, 5_000));
    expect(sombra()).toBeNull();
    soltar(barra);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(de(CAMBIAR)).toEqual([]);
  });

  it('si la página corre con el puntero quieto, la sombra sigue a la fila que quedó debajo', async () => {
    const { barra } = await abrir();
    llevar(barra, { fila: 0, dias: 1 });
    expect(sombra()).toHaveTextContent('201');
    document.elementFromPoint = () => filas()[1] ?? null;
    fireEvent.scroll(window);
    expect(sombra()).toHaveTextContent('202');
    expect(barra).toHaveAttribute('data-llevada');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(barra).not.toHaveAttribute('data-llevada');
  });

  it('la de un huésped alojado dice que solo se alarga', async () => {
    const alojada = estadiaDe({ entrada: dia(-1), salida: dia(2) });
    const { barra, de } = await abrir({}, [habitacionDe('201', [alojada]), habitacionDe('202')]);
    llevar(barra, { fila: 1 });
    expect(sombra()).toHaveTextContent('202: ya empezó, solo se alarga');
    soltar(barra);
    expect(de(CAMBIAR)).toEqual([]);
  });

  it('al cerrar el aviso el foco vuelve a la reserva', async () => {
    const { barra } = await abrir();
    llevar(barra, { fila: 1 });
    soltar(barra);
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar' }));
    expect(document.activeElement).toHaveAttribute('data-reserva');
  });
});

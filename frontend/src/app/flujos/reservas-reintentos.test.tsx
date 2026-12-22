import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { conReservas, cotiza, COTIZAR, familiar, RESERVAR, tipoDe } from './datos-reservas';

const sinSenal = () => fallo({ tipo: 'red' as const });
const boton = (name: string) => screen.getByRole('button', { name });

describe('Lo que pasa con el tiempo (#80)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('si el precio cambia mientras hablan no reserva hasta que se lo digan', async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    let total = '180000.00';
    const { de } = renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: (...datos) => cotiza([tipoDe({ total }), familiar()])(...datos),
    });
    await usuario.click(await screen.findByRole('radio', { name: /Doble/ }));
    await usuario.click(boton('Reservar sin sus datos'));
    total = '200000.00';
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    expect(await screen.findByText('El precio acaba de cambiar')).toBeInTheDocument();
    await usuario.click(boton('Crear reserva'));
    expect(de(RESERVAR)).toHaveLength(0);
    await usuario.click(boton('Ya se lo dije'));
    await usuario.click(boton('Crear reserva'));
    await waitFor(() => {
      expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ totalVisto: total });
    });
  });

  it('insiste a los 2, 5 y 15 segundos, y después cada minuto', async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    const { de } = renderizarApp('/reservas/nueva', { ...conReservas(), [RESERVAR]: sinSenal });
    await usuario.click(await screen.findByRole('radio', { name: /Doble/ }));
    await usuario.click(boton('Reservar sin sus datos'));
    await usuario.click(boton('Crear reserva'));
    await screen.findByText('Todavía no está confirmada');
    for (const [ms, veces] of [
      [2_000, 2],
      [5_000, 3],
      [15_000, 4],
      [59_000, 4],
      [1_000, 5],
      [60_000, 6],
    ] as const) {
      await act(() => vi.advanceTimersByTimeAsync(ms));
      expect(de(RESERVAR)).toHaveLength(veces);
    }
    await usuario.click(boton('Reintentar ahora'));
    await waitFor(() => {
      expect(de(RESERVAR)).toHaveLength(7);
    });
  });
});

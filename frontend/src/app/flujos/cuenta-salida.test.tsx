import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { sumarDias } from '@gesthor/dominio';

import { conPin } from './apoyo-buscador';
import { renglon } from './datos-folios';
import { HOY, MANANA } from './datos-reservas';
import { abrirSalida, AYER, cierreDe, SALIR } from './datos-salida';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const HACER = 'Hacer el check\u2011out';
/** El botón ignora el toque que ya iba en camino cuando apareció. */
const hacer = async () => {
  const boton = await screen.findByRole('button', { name: HACER });
  const ahora = performance.now();
  vi.spyOn(performance, 'now').mockReturnValue(ahora + 1000);
  fireEvent.click(boton);
};
const saldo = async () => within(await screen.findByRole('region', { name: 'Saldo' }));

describe('hacer el check-out desde la cuenta (#102)', () => {
  it('con la cuenta en cero, un toque y queda dicho', async () => {
    const { de } = abrirSalida();
    expect(await screen.findByText(/Revisa si falta algún consumo/)).toBeVisible();
    await hacer();
    expect(await screen.findByText('Listo el check-out de Luz Marina Pérez')).toBeVisible();
    expect(screen.getByText('Los cargos ya no cambian. Limpieza ya sabe que salió.')).toBeVisible();
    expect((await saldo()).getByText('Ya salió')).toBeVisible();
    expect(de(SALIR)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: HACER })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Agregar consumo' })).toBeNull();
    expect((await axe.run(document.body)).violations).toEqual([]);
  });

  it('un toque que ya iba en camino no lo hace', async () => {
    const { de } = abrirSalida();
    fireEvent.click(await screen.findByRole('button', { name: HACER }));
    expect(de(SALIR)).toHaveLength(0);
  });

  it('anotado un día después no dice nada de limpieza', async () => {
    abrirSalida({ reserva: { entrada: sumarDias(HOY, -2), salida: AYER, huesped: null } });
    await hacer();
    expect(await screen.findByText('Listo el check-out de la reserva 1042')).toBeVisible();
    expect(screen.getByText('Los cargos ya no cambian.')).toBeVisible();
  });

  it('después del check-out no se anulan consumos ni se divide', async () => {
    abrirSalida({ cierre: cierreDe('x'), movimientos: [renglon({})] });
    expect(await screen.findByText('2 gaseosas')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Anular/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dividir la cuenta' })).toBeNull();
    // Lo que falte se sigue cobrando.
    expect(screen.getByRole('button', { name: 'Registrar pago' })).toBeVisible();
  });
});

describe('lo que falta para el check-out (#102)', () => {
  it.each([
    [{ movimientos: [] }, 'Cuando no falte nada por pagar, podrás hacer el check-out.'],
    [{ reserva: { salida: MANANA } }, /^Hoy no es su día de salida: es el .* Ese día harás aquí/],
  ])('lo dice en vez de apagar el botón', async (caso, texto) => {
    abrirSalida(caso);
    expect(await screen.findByText(texto)).toBeVisible();
    expect(screen.queryByRole('button', { name: HACER })).toBeNull();
  });

  it('si sobra dinero, recepción sabe quién lo devuelve', async () => {
    const pago = { tipo: 'pago', concepto: null, medio: 'efectivo' } as const;
    abrirSalida({ movimientos: [renglon({ ...pago, monto: '200000.00' })] });
    expect(
      await screen.findByText(
        'La devolución la registra el dueño o el administrador. Después podrás hacer el check-out.',
      ),
    ).toBeVisible();
  });

  it('sin check-in, lo siguiente es hacerlo', async () => {
    const { enrutador } = abrirSalida({ reserva: { llegada: null } });
    expect(await screen.findByText(/^Falta el check-in\./)).toBeVisible();
    fireEvent.click(
      screen.getByRole('link', { name: 'Hacer check-in, reserva 1042, Luz Marina Pérez' }),
    );
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toMatch(/check-in$/);
    });
  });

  it('con PIN lo hace el día de salida; después pide la contraseña', async () => {
    const { de } = abrirSalida({}, conPin);
    await hacer();
    expect(await screen.findByText('Listo el check-out de Luz Marina Pérez')).toBeVisible();
    expect(de(SALIR)).toHaveLength(1);
    cleanup();
    vi.restoreAllMocks();
    const otra = abrirSalida({ reserva: { entrada: sumarDias(HOY, -2), salida: AYER } }, conPin);
    await hacer();
    expect(await screen.findByLabelText(/^Contraseña/)).toBeVisible();
    expect(otra.de(SALIR)).toHaveLength(0);
  });

  it('si se canceló, no se habla del check-out', async () => {
    abrirSalida({
      reserva: { cancelacion: { motivo: 'huesped', penalidad: '0.00' }, llegada: null },
    });
    await saldo();
    expect(screen.queryByText(/check-out/)).toBeNull();
    expect(screen.queryByRole('button', { name: HACER })).toBeNull();
  });
});

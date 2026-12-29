import { exito, fallo } from '@gesthor/dominio';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { conPin } from './apoyo-buscador';
import { FOLIO } from './datos-folios';
import { conReservas, HOY, MANANA } from './datos-reservas';
import { SALIR } from './datos-salida';
import { abrirAntes, ANTES } from './datos-salir-antes';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const DUENO = conReservas('folios.gestionar', 'folios.anular_pagos');
const abrir = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Se va hoy' }));
  return within(await screen.findByRole('dialog', { name: '¿Se va hoy?' }));
};
const quitar = () => screen.getByRole('button', { name: /^Quitar \d noche/ });
const rechazo = (codigo: string) => () =>
  fallo({ tipo: 'respuesta' as const, estado: 409, cuerpo: { codigo, estado: 409, mensaje: 'x' } });

describe('irse antes de lo reservado (#102)', () => {
  it('dice cuánto queda antes de quitar nada, y manda lo que se vio', async () => {
    const { de } = abrirAntes();
    expect(await screen.findByText(/^Hoy no es su día de salida: es el/)).toBeVisible();
    const dialogo = await abrir();
    expect(dialogo.getByText('3 noches')).toBeVisible();
    expect(dialogo.getByText('1 noche')).toBeVisible();
    expect(dialogo.getByRole('status')).toHaveTextContent(/Falta por pagar \$\s180\.000\./);
    expect((await axe.run(document.body)).violations).toEqual([]);
    fireEvent.click(quitar());
    expect(await screen.findByText('Luz Marina Pérez se va hoy')).toBeVisible();
    expect(
      screen.getByText(/^Se quitaron 3 noches\. Falta por pagar \$\s180\.000\./),
    ).toBeVisible();
    expect(de(ANTES).map((l) => l.cuerpo)).toEqual([
      { salida: HOY, totalVisto: '180000.00', versionVista: 2 },
    ]);
    expect(screen.queryByRole('button', { name: 'Se va hoy' })).toBeNull();
  });

  it.each([
    ['a recepción se le dice antes quién lo devuelve', {}, 1],
    ['quien puede devolverlo no necesita avisarle a nadie', DUENO, 0],
  ])('si ya pagó todo, dice cuánto queda a su favor: %s', async (_, quien, avisos) => {
    abrirAntes({ pagado: '720000.00' }, quien);
    const queda = (await abrir()).getByRole('status');
    expect(queda).toHaveTextContent(/A favor del huésped: \$\s540\.000\./);
    expect(within(queda).queryAllByText(/^La devolución la registra/)).toHaveLength(avisos);
  });

  it('si llegó hoy paga esta noche, y con la cuenta en cero hace el check-out hoy', async () => {
    const { de } = abrirAntes({ desde: HOY, pagado: '180000.00', cuantas: 2 });
    const dialogo = await abrir();
    expect(dialogo.getByText(/Llegó hoy: paga esta noche/)).toBeVisible();
    fireEvent.click(quitar());
    const hacer = await screen.findByRole('button', { name: 'Hacer el check\u2011out hoy' });
    expect(de(ANTES)[0]?.cuerpo).toMatchObject({ salida: MANANA });
    fireEvent.click(hacer);
    expect(de(SALIR)).toHaveLength(0);
    const ahora = performance.now();
    vi.spyOn(performance, 'now').mockReturnValue(ahora + 1000);
    fireEvent.click(hacer);
    await waitFor(() => {
      expect(de(SALIR)).toHaveLength(1);
    });
  });

  it('si la cuenta cambió no quita nada, y se puede seguir con lo nuevo', async () => {
    let veces = 0;
    const app = abrirAntes(
      {},
      {
        [ANTES]: () => {
          veces += 1;
          if (veces === 1) {
            app.estado.version = 5;
            return rechazo('salida.cambio_la_cuenta')();
          }
          app.estado.noches = 1;
          return exito(app.folio());
        },
      },
    );
    await abrir();
    fireEvent.click(quitar());
    expect(await screen.findByText('La cuenta cambió')).toBeVisible();
    await waitFor(() => {
      expect(app.de(FOLIO).length).toBeGreaterThan(1);
    });
    fireEvent.click(quitar());
    expect(await screen.findByText('Luz Marina Pérez se va hoy')).toBeVisible();
    expect(app.de(ANTES).at(-1)?.cuerpo).toMatchObject({ versionVista: 5 });
  });

  it('sin saber si quedó, reintenta lo mismo', async () => {
    // Sin internet: tampoco se puede volver a leer.
    let caida = false;
    const app = abrirAntes(
      {},
      {
        [ANTES]: () => {
          caida = true;
          return fallo({ tipo: 'red' as const });
        },
        [FOLIO]: () => (caida ? fallo({ tipo: 'red' as const }) : exito(app.folio())),
      },
    );
    const { de } = app;
    await abrir();
    fireEvent.click(quitar());
    await waitFor(() => {
      expect(screen.getByText('No sabemos si quedó anotado que se va hoy')).toBeVisible();
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(de(ANTES)).toHaveLength(2);
    });
    expect(de(ANTES)[0]?.cuerpo).toEqual(de(ANTES)[1]?.cuerpo);
  });

  it.each([
    [{}, /pídele al dueño o al administrador que deshaga/],
    [DUENO, /primero deshaz lo que se le pasó/],
  ])('si ya la debe una empresa, dice qué hacer primero', async (quien, texto) => {
    abrirAntes({ aCargo: '720000.00' }, quien);
    expect(await screen.findByText(texto)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Se va hoy' })).toBeNull();
  });

  it('con PIN pide la contraseña', async () => {
    const { de } = abrirAntes({}, conPin);
    const boton = await screen.findByRole('button', { name: 'Se va hoy' });
    expect(screen.getByText('Te pediremos tu contraseña.')).toBeVisible();
    fireEvent.click(boton);
    expect(screen.queryByRole('dialog', { name: '¿Se va hoy?' })).toBeNull();
    expect(de(ANTES)).toHaveLength(0);
  });
});

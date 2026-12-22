import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, PERFIL } from './app-falsa';
import { abrirPregunta, abrirReservas as abrirApp, tocar } from './apoyo-cancelar';
import { POR_NUMERO, reservaDe } from './datos-reservas';

describe('Buscar una reserva por su número (#95)', () => {
  const buscar = async (texto: string) => {
    await userEvent.type(await screen.findByLabelText('Número de reserva'), `${texto}{Enter}`);
  };

  it('la encuentra, la cancela ahí mismo y vuelve a la lista', async () => {
    const { de } = abrirApp({ [POR_NUMERO]: () => exito(reservaDe()) });
    await buscar('# 1.042');
    const lista = await screen.findByRole('list', { name: 'Reserva encontrada' });
    expect(de(POR_NUMERO)[0]?.parametros).toEqual({ numero: '1042' });
    expect(screen.queryByRole('list', { name: 'Últimas reservas' })).not.toBeInTheDocument();
    await abrirPregunta();
    await tocar('Cancelar la reserva');
    await waitFor(() => {
      expect(lista).toHaveTextContent('Cancelada');
    });
    await tocar('Ver las últimas reservas');
    expect(await screen.findByRole('list', { name: 'Últimas reservas' })).toBeInTheDocument();
  });

  it('un texto que no es un número no pregunta nada', async () => {
    const { de } = abrirApp();
    await buscar('Luz');
    expect(
      screen.getByText('Escribe el número de la reserva, por ejemplo 1042.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Número de reserva')).toHaveFocus();
    expect(de(POR_NUMERO)).toHaveLength(0);
  });

  it('si no está lo dice, y con PIN explica cuáles no se ven', async () => {
    abrirApp({
      [POR_NUMERO]: () => error(404, 'reserva.no_encontrada'),
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
    });
    await buscar('9999');
    expect(await screen.findByText('No encontramos la reserva 9999')).toBeInTheDocument();
    expect(screen.getByText(/entra con tu contraseña para verla/)).toBeInTheDocument();
  });

  it('un corte no se confunde con que no exista', async () => {
    abrirApp({ [POR_NUMERO]: () => fallo({ tipo: 'red' }) });
    await buscar('1042');
    expect(await screen.findByText('No pudimos buscarla')).toBeInTheDocument();
  });
});

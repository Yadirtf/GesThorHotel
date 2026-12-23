import axe from 'axe-core';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo, sumarDias } from '@gesthor/dominio';

import { error, PERFIL } from './app-falsa';
import {
  abrirPregunta,
  abrirReservas as abrirApp,
  cancela,
  COBRO,
  costo,
  tocar,
} from './apoyo-cancelar';
import { CANCELAR, COSTO, HOY, ULTIMAS } from './datos-reservas';

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };

describe('Cancelar una reserva (#95)', () => {
  it('a tiempo no cobra: lo dice antes, cancela y la deja marcada en la lista', async () => {
    const { de } = abrirApp();
    await abrirPregunta();
    const dialogo = screen.getByRole('dialog', { name: '¿Cancelar la reserva 1042?' });
    expect(await within(dialogo).findByText('No se cobra nada')).toBeInTheDocument();
    expect(dialogo).toHaveTextContent('puede cancelar gratis hasta las 3:00 p. m. del');
    expect(within(dialogo).queryByRole('checkbox')).not.toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await tocar('Cancelar la reserva');
    expect(await screen.findByText('Cancelada la reserva 1042')).toBeInTheDocument();
    expect(de(CANCELAR)[0]?.cuerpo).toEqual({ motivo: 'huesped', penalidadVista: '0.00' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const lista = screen.getByRole('list', { name: 'Últimas reservas' });
    expect(lista).toHaveTextContent('Cancelada');
    expect(lista).toHaveTextContent('Sin cobro');
    expect(within(lista).queryByRole('button')).not.toBeInTheDocument();
  });

  it('fuera de plazo dice cuánto corresponde cobrar, y un error del hotel lo quita', async () => {
    const { de } = abrirApp({ [COSTO]: costo(COBRO) });
    await abrirPregunta();
    expect(await screen.findByText(/Corresponde cobrar \$\s36\.000/)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveTextContent(/Es el 20\s% del total \(\$\s180\.000\)/);
    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'Fue por un error o problema del hotel: cancelar sin cobro',
      }),
    );
    expect(screen.getByText('No se cobra nada')).toBeInTheDocument();
    await tocar('Cancelar la reserva');
    expect(await screen.findByText('Cancelada la reserva 1042')).toBeInTheDocument();
    expect(de(CANCELAR)[0]?.cuerpo).toEqual({ motivo: 'hotel', penalidadVista: '0.00' });
  });

  it('con PIN no se cancela sin cobro: pide la contraseña sin mandar nada', async () => {
    const { de } = abrirApp({
      [COSTO]: costo(COBRO),
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
    });
    await abrirPregunta();
    await userEvent.click(await screen.findByRole('checkbox'));
    expect(screen.getByText('Esto se hace con contraseña')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar la reserva' })).not.toBeInTheDocument();
    expect(de(CANCELAR)).toHaveLength(0);
  });

  it('marca que no llegó y deja a la vista lo que corresponde cobrar', async () => {
    const { de } = abrirApp(
      { [COSTO]: costo(COBRO, { opciones: [{ motivo: 'no-show', penalidad: COBRO }] }) },
      { cancelable: ['no-show'], entrada: sumarDias(HOY, -2) },
    );
    expect(await screen.findByText('Luz Marina Pérez')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Cancelar reserva/ })).not.toBeInTheDocument();
    await tocar('No llegó, reserva 1042, Luz Marina Pérez');
    expect(screen.getByRole('dialog', { name: '¿Luz Marina Pérez no llegó?' })).toBeVisible();
    await tocar('Marcar que no llegó');
    expect(await screen.findByText('Reserva 1042: no llegó')).toBeInTheDocument();
    expect(de(CANCELAR)[0]?.cuerpo).toEqual({ motivo: 'no-show', penalidadVista: COBRO });
    expect(screen.getByText(/^Por cobrar: \$\s36\.000$/)).toBeInTheDocument();
  });

  it('si el cobro cambia mientras hablan, no cancela hasta que se lo digan', async () => {
    let vigente = '0.00';
    const { de } = abrirApp({
      [COSTO]: () => costo(vigente)(),
      [CANCELAR]: (cuerpo) => {
        if ((cuerpo as { penalidadVista: string }).penalidadVista === vigente) {
          return cancela(cuerpo);
        }
        return error(409, 'reserva.penalidad_cambio');
      },
    });
    await abrirPregunta();
    await screen.findByText('No se cobra nada');
    vigente = COBRO;
    await tocar('Cancelar la reserva');
    expect(await screen.findByText(/Ahora corresponde cobrar \$\s36\.000/)).toBeInTheDocument();
    const seguir = screen.getByRole('button', { name: 'Ya se lo dije: cancelar' });
    await userEvent.click(seguir);
    // Ese toque llegó tan rápido que iba para el botón anterior.
    expect(de(CANCELAR)).toHaveLength(1);
    await new Promise((listo) => setTimeout(listo, 550));
    await userEvent.click(seguir);
    expect(await screen.findByText('Cancelada la reserva 1042')).toBeInTheDocument();
    expect(de(CANCELAR)[1]?.cuerpo).toMatchObject({ penalidadVista: COBRO });
  });

  it('sin respuesta no la da por cancelada: reintenta, o lo recuerda al cerrar', async () => {
    let hayRed = false;
    abrirApp({
      [CANCELAR]: (cuerpo) => (hayRed ? cancela(cuerpo) : fallo({ tipo: 'red' })),
    });
    await abrirPregunta();
    await tocar('Cancelar la reserva');
    expect(await screen.findByText('No sabemos si quedó cancelada')).toBeInTheDocument();
    await tocar('Volver');
    expect(await screen.findByText('Revisa la reserva 1042')).toBeInTheDocument();
    await tocar('Actualizar la lista');
    await waitFor(() => {
      expect(screen.queryByText('Revisa la reserva 1042')).not.toBeInTheDocument();
    });
    hayRed = true;
    await abrirPregunta();
    await tocar('Cancelar la reserva');
    expect(await screen.findByText('Cancelada la reserva 1042')).toBeInTheDocument();
  });

  it('si no se sabe el cobro no se puede confirmar', async () => {
    let hayRed = false;
    abrirApp({ [COSTO]: () => (hayRed ? costo('0.00')() : fallo({ tipo: 'red' })) });
    await abrirPregunta();
    expect(await screen.findByText('No pudimos calcular el cobro')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar la reserva' })).not.toBeInTheDocument();
    hayRed = true;
    await tocar('Reintentar');
    expect(await screen.findByText('No se cobra nada')).toBeInTheDocument();
  });

  it.each([
    [COSTO, 409, 'reserva.ya_cancelada', 'La reserva 1042 ya no está activa'],
    [CANCELAR, 409, 'reserva.ya_cancelada', 'La reserva 1042 ya no está activa'],
    [CANCELAR, 409, 'reserva.no_se_puede_cancelar', 'Hoy no se puede hacer esto'],
    [CANCELAR, 403, 'x', 'No tienes permiso para cancelar reservas'],
  ])('%s %i %s: explica por qué no y al volver actualiza la lista', async (ruta, n, codigo, t) => {
    const { de } = abrirApp({ [ruta]: () => error(n, codigo) });
    await abrirPregunta();
    if (ruta === CANCELAR) await tocar('Cancelar la reserva');
    expect(await screen.findByText(t)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar la reserva' })).not.toBeInTheDocument();
    await tocar('Volver');
    await waitFor(() => {
      expect(de(ULTIMAS)).toHaveLength(2);
    });
  });
});

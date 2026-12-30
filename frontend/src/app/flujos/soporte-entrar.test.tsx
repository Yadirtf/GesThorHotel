import { exito, fallo } from '@gesthor/dominio';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import { error, renderizarApp } from './app-falsa';
import { ficha, HOTEL, RUTA_FICHA, VER } from './datos-clientes';
import { abrirDialogo, conSoporte, ENTRAR, franja, llenar } from './datos-soporte';

afterEach(cleanup);
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };

describe('entrar como el hotel (#118)', () => {
  it('pide motivo, contraseña y código, y abre el Inicio del hotel', async () => {
    const { de, enrutador } = renderizarApp(RUTA_FICHA, conSoporte());
    const dialogo = await abrirDialogo();
    expect(within(dialogo).getByLabelText(/¿Por qué entras\?/)).toHaveFocus();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Entrar a mirar' }));
    expect(within(dialogo).getByText(/^Cuenta un poco más/)).toBeVisible();
    expect(within(dialogo).getByLabelText(/¿Por qué entras\?/)).toHaveFocus();
    expect(de(ENTRAR)).toHaveLength(0);
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    await llenar();
    expect(await franja()).toHaveTextContent('Hotel Sol SAS· Solo lectura · Quedan 30 min');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hotel Sol SAS' }),
    ).toBeInTheDocument();
    expect(de(ENTRAR)[0]?.cuerpo).toEqual({
      hotelId: HOTEL,
      motivo: 'La caja del martes no cuadra',
      contrasena: 'mi clave segura',
      codigo: '123456',
    });
    expect(enrutador.state.location.pathname).toBe('/');
    // Ni la consola ni la cuenta de quien mira.
    expect(screen.queryByRole('link', { name: 'Consola' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Tu cuenta/ })).not.toBeInTheDocument();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
  });

  it('si no coinciden, conserva el motivo y vacía el código', async () => {
    renderizarApp(
      RUTA_FICHA,
      conSoporte({ [ENTRAR]: () => error(403, 'cuenta.reautenticacion_invalida') }),
    );
    await llenar();
    expect(await screen.findByRole('alert')).toHaveTextContent('no coinciden');
    expect(screen.getByLabelText(/¿Por qué entras\?/)).toHaveValue('La caja del martes no cuadra');
    expect(screen.getByLabelText(/Código de tu app/)).toHaveValue('');
    expect(screen.getByLabelText(/Código de tu app/)).toHaveFocus();
  });

  it.each([
    [fallo({ tipo: 'red' } as const), 'No sabemos si alcanzó a abrirse'],
    [error(429, 'solicitud.limite_cuenta'), 'tope de 10 intentos'],
    [error(429, 'cuenta.bloqueada', 'Espera 5 minutos'), 'Espera 5 minutos'],
    [error(503), 'no está disponible'],
    [error(500), 'Algo salió mal de nuestro lado'],
  ])('explica por qué no entró (%#)', async (respuesta, texto) => {
    renderizarApp(RUTA_FICHA, conSoporte({ [ENTRAR]: () => respuesta }));
    await llenar();
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(screen.getByRole('button', { name: 'Entrar a mirar' })).toBeEnabled();
  });

  it('lo que la API no acepta del motivo se dice en su campo', async () => {
    renderizarApp(
      RUTA_FICHA,
      conSoporte({ [ENTRAR]: () => error(400, 'soporte.motivo_invalido') }),
    );
    await llenar();
    expect(await screen.findByText(/^Escríbelo de nuevo en una línea/)).toBeVisible();
    expect(screen.getByLabelText(/¿Por qué entras\?/)).toHaveFocus();
  });

  it.each([
    [error(404, 'consola.hotel_inexistente'), 'Este cliente no existe'],
    [error(403, 'consola.solo_operador'), 'Desde aquí no puedes entrar'],
  ])('si no hay nada que reintentar, solo se cierra (%#)', async (respuesta, texto) => {
    renderizarApp(RUTA_FICHA, conSoporte({ [ENTRAR]: () => respuesta }));
    await llenar();
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(screen.queryByRole('button', { name: 'Entrar a mirar' })).not.toBeInTheDocument();
  });

  it('sin sedes activas no se ofrece', async () => {
    renderizarApp(RUTA_FICHA, conSoporte({ [VER]: () => exito(ficha([], 0)) }));
    expect(await screen.findByRole('heading', { name: 'Hotel Sol SAS' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Entrar como el hotel' })).not.toBeInTheDocument();
  });
});

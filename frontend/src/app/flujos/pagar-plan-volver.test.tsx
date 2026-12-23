import { exito, fallo } from '@gesthor/dominio';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { error, type Manejadores, PERFIL, renderizarApp } from './app-falsa';
import { COMO_OPERADOR, CONFIRMAR, orden, ORDEN_ID, RUTA_ORDEN, VER } from './datos-pago';

const abrir = (ruta: string, extra: Manejadores) =>
  renderizarApp(ruta, { ...COMO_OPERADOR, ...extra });
const titulo = (name: string) => screen.findByRole('heading', { level: 1, name });
const sinRed = () => fallo({ tipo: 'red' } as never);

afterEach(() => {
  vi.useRealTimers();
});

describe('al volver de Wompi', () => {
  it('le pregunta al servidor por la transacción y espera hasta que la resuelve', async () => {
    let veces = 0;
    const app = abrir(`${RUTA_ORDEN}?id=1234-567&env=test`, {
      [CONFIRMAR]: () => {
        veces += 1;
        return exito(veces === 1 ? orden('pendiente', 'pendiente') : orden('pagada', 'aprobado'));
      },
    });
    await titulo('Estamos confirmando tu pago');
    expect(screen.queryByRole('button', { name: /^Pagar/ })).toBeNull();
    expect(app.de(CONFIRMAR)[0]).toMatchObject({
      cuerpo: { transaccionId: '1234-567' },
      parametros: { ordenId: ORDEN_ID },
    });
    await screen.findByRole(
      'heading',
      { level: 1, name: 'Pago de prueba aprobado' },
      { timeout: 5000 },
    );
    expect(screen.getByText('gta-abc')).toBeVisible();
  }, 10_000);

  it('un corte de red mientras confirma no borra la orden: sigue intentando', async () => {
    let veces = 0;
    abrir(`${RUTA_ORDEN}?id=tx`, {
      [CONFIRMAR]: () => {
        veces += 1;
        if (veces === 2) return sinRed();
        return exito(veces === 1 ? orden('pendiente', 'pendiente') : orden('pagada', 'aprobado'));
      },
    });
    await titulo('Estamos confirmando tu pago');
    await screen.findByText('Sin conexión. Seguimos intentando.', {}, { timeout: 5000 });
    expect(screen.getByText('Plan Esencial')).toBeVisible();
    await screen.findByRole(
      'heading',
      { level: 1, name: 'Pago de prueba aprobado' },
      { timeout: 5000 },
    );
  }, 15_000);

  it('si tarda y Wompi no conoce el pago, deja volver a pagar; al final para y se revisa a mano', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const app = abrir(`${RUTA_ORDEN}?id=tx`, {
      [CONFIRMAR]: () => exito(orden('pendiente', 'creado')),
    });
    await titulo('Estamos confirmando tu pago');
    await act(() => vi.advanceTimersByTimeAsync(65_000));
    await titulo('Aún no vemos tu pago');
    expect(screen.getByRole('link', { name: 'Volver a pagar' })).toHaveAttribute(
      'href',
      RUTA_ORDEN,
    );
    await act(() => vi.advanceTimersByTimeAsync(600_000));
    await screen.findByText('Dejamos de revisar solos.');
    const antes = app.de(CONFIRMAR).length;
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(app.de(CONFIRMAR)).toHaveLength(antes);
    act(() => {
      screen.getByRole('button', { name: 'Revisar ahora' }).click();
    });
    await screen.findByText('Revisando con Wompi…');
  }, 20_000);

  it('si la sesión venció, al entrar vuelve al pago con su transacción', async () => {
    let dentro = false;
    const app = abrir(`${RUTA_ORDEN}?id=1234-567`, {
      'POST /api/v1/sesion/renovar': () => error(401, 'sesion.invalida'),
      'POST /api/v1/sesion': () => {
        dentro = true;
        return exito({
          estado: 'abierta',
          tokenAcceso: 't',
          venceEn: new Date(Date.now() + 600_000).toISOString(),
        });
      },
      'GET /api/v1/sesion/yo': () => (dentro ? exito({ ...PERFIL, operador: true }) : error(401)),
      [CONFIRMAR]: () => exito(orden('pagada', 'aprobado')),
    });
    await userEvent.type(await screen.findByLabelText(/correo/i), 'ana@hotel.co');
    await userEvent.type(screen.getByLabelText(/^contraseña/i), 'una clave larga de prueba');
    await userEvent.click(screen.getByRole('button', { name: /^entrar/i }));
    await titulo('Pago de prueba aprobado');
    expect(app.de(CONFIRMAR)[0]?.cuerpo).toEqual({ transaccionId: '1234-567' });
  });

  it('un id de solo cifras también sirve, y uno raro se ignora', async () => {
    const app = abrir(`${RUTA_ORDEN}?id=12345`, {
      [CONFIRMAR]: () => exito(orden('pagada', 'aprobado')),
    });
    await titulo('Pago de prueba aprobado');
    expect(app.de(CONFIRMAR)[0]?.cuerpo).toEqual({ transaccionId: '12345' });
  });

  it('una transacción inventada en la dirección no aprueba nada', async () => {
    abrir(`${RUTA_ORDEN}?id=../../otra`, { [VER]: () => exito(orden()) });
    await titulo('Revisa y paga');
  });

  it('un pago rechazado se puede volver a intentar', async () => {
    abrir(`${RUTA_ORDEN}?id=tx`, { [CONFIRMAR]: () => exito(orden('pendiente', 'rechazado')) });
    await titulo('El pago no se aprobó');
    expect(screen.getByRole('button', { name: /^Pagar/ })).toBeEnabled();
  });

  it('un pago devuelto no se ofrece pagar otra vez', async () => {
    abrir(RUTA_ORDEN, { [VER]: () => exito(orden('anulada', 'anulado')) });
    await titulo('Este pago se devolvió');
    expect(screen.queryByRole('button', { name: /^Pagar/ })).toBeNull();
  });
});

describe('cuando la orden no se puede abrir', () => {
  it.each([
    [404, 'orden.no_encontrada', 'No encontramos esta orden'],
    [403, 'acceso.denegado', 'Solo el dueño del hotel puede pagar'],
    [409, 'cobro.cerrado', 'Todavía no se puede pagar en línea'],
    [429, 'limite', 'Son muchos intentos seguidos'],
  ])('%i %s: %s', async (estado, codigo, texto) => {
    abrir(RUTA_ORDEN, { [VER]: () => error(estado, codigo) });
    expect(await screen.findByText(texto)).toBeVisible();
  });

  it('sin conexión, se reintenta', async () => {
    let hay = false;
    abrir(RUTA_ORDEN, {
      [VER]: () => (hay ? exito(orden()) : sinRed()),
    });
    await screen.findByText('No hay conexión');
    hay = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await titulo('Revisa y paga');
  });
});

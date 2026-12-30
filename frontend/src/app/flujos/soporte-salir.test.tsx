import { exito, fallo } from '@gesthor/dominio';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CON_SESION, error, renderizarApp, SIN_SESION } from './app-falsa';
import { HOTEL, RUTA_FICHA } from './datos-clientes';
import { abrirDialogo, ACCESO_ID, conSoporte, franja, llenar, SALIR, salir } from './datos-soporte';
import { ULTIMAS } from './datos-reservas';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-30T12:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ABIERTO = { 'gesthor.soporte': `${ACCESO_ID} ${HOTEL}` };
const guardado = () => globalThis.sessionStorage.getItem('gesthor.soporte');
const pasan = (minutos: number) => {
  vi.setSystemTime(Date.now() + minutos * 60_000);
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

describe('dejar de mirar un hotel (#118)', () => {
  it('cierra el acceso, vuelve a la ficha y lo dice una vez', async () => {
    const { de, enrutador } = renderizarApp(RUTA_FICHA, conSoporte());
    await llenar();
    await franja();
    expect(guardado()).toBe(`${ACCESO_ID} ${HOTEL} 0`);
    await salir();
    expect(await screen.findByText('Saliste de Hotel Sol SAS')).toBeInTheDocument();
    expect(de(SALIR)).toMatchObject([{ cuerpo: { accesoId: ACCESO_ID }, deVisita: false }]);
    expect(enrutador.state.location.pathname).toBe(RUTA_FICHA);
    expect(guardado()).toBeNull();
    expect(screen.queryByRole('region', { name: 'Acceso de soporte' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Tu cuenta/ }).length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(enrutador.state.location.state.soporteTermino).toBeUndefined();
    });
  });

  it('después de salir, «Atrás» no abre lo que se estaba mirando', async () => {
    const { enrutador } = renderizarApp('/consola', conSoporte());
    await waitFor(() => {
      expect(enrutador.state.status).toBe('idle');
    });
    await act(() => enrutador.navigate({ href: RUTA_FICHA }));
    await llenar();
    await screen.findByText('¿Qué te contó el hotel?');
    await act(() => enrutador.navigate({ to: '/calendario' }));
    await act(() => enrutador.navigate({ to: '/reservas' }));
    await salir();
    await screen.findByText('Saliste de Hotel Sol SAS');
    act(() => {
      enrutador.history.back();
    });
    await waitFor(() => {
      expect(enrutador.state.location.pathname).toBe('/consola/clientes');
    });
  });

  it('si la API no confirma el cierre, no dice que quedó anotado', async () => {
    renderizarApp(RUTA_FICHA, conSoporte({ [SALIR]: () => error(500) }));
    await llenar();
    await franja();
    await salir();
    expect(await screen.findByText('Ya no estás viendo Hotel Sol SAS')).toBeInTheDocument();
    expect(screen.queryByText(/Quedó anotado/)).not.toBeInTheDocument();
  });

  it('sin red ya no se ve el hotel, y se puede reintentar', async () => {
    let sirve = false;
    const { de } = renderizarApp(
      RUTA_FICHA,
      conSoporte({ [SALIR]: () => (sirve ? exito(undefined) : fallo({ tipo: 'red' })) }),
    );
    await llenar();
    await franja();
    await salir();
    expect(await screen.findByRole('heading', { name: 'No hay conexión' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Acceso de soporte' })).not.toBeInTheDocument();
    sirve = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Saliste de Hotel Sol SAS')).toBeInTheDocument();
    expect(de(SALIR)).toHaveLength(2);
  });

  it('avisa a los 5 minutos y sale solo al acabarse', async () => {
    const { de } = renderizarApp(RUTA_FICHA, conSoporte());
    await llenar();
    await franja();
    pasan(25);
    expect(
      await screen.findByText('Quedan 5 minutos para mirar Hotel Sol SAS'),
    ).toBeInTheDocument();
    pasan(4.5);
    expect(await franja()).toHaveTextContent('Menos de 1 min');
    pasan(1);
    expect(await screen.findByText('Se acabaron los 30 minutos')).toBeInTheDocument();
    // La API ya lo cerró.
    expect(de(SALIR)).toHaveLength(0);
    // La llamada puede seguir: el motivo no se escribe otra vez; lo demás sí.
    const dialogo = within(await abrirDialogo());
    expect(dialogo.getByLabelText(/¿Por qué entras\?/)).toHaveValue('La caja del martes no cuadra');
    expect(dialogo.getByLabelText(/Tu contraseña/)).toHaveValue('');
  });

  it('si la API deja de aceptarlo, vuelve y dice por qué pudo ser', async () => {
    const { enrutador } = renderizarApp(RUTA_FICHA, conSoporte({ [ULTIMAS]: () => error(401) }));
    await llenar();
    await screen.findByText('¿Qué te contó el hotel?');
    await act(() => enrutador.navigate({ to: '/reservas' }));
    expect(await screen.findByText('El acceso a Hotel Sol SAS terminó')).toBeInTheDocument();
  });

  it('al recargar cierra el que estaba abierto, en cualquier pantalla', async () => {
    const { de, llamadas, enrutador } = renderizarApp(
      '/calendario',
      conSoporte(),
      undefined,
      null,
      null,
      ABIERTO,
    );
    expect(
      await screen.findByText('Al recargar se cerró el acceso a Hotel Sol SAS'),
    ).toBeInTheDocument();
    expect(de(SALIR)[0]?.cuerpo).toEqual({ accesoId: ACCESO_ID });
    expect(enrutador.state.location.pathname).toBe(RUTA_FICHA);
    expect(guardado()).toBeNull();
    expect(llamadas.some((l) => l.deVisita || l.clave.includes('calendario'))).toBe(false);
  });

  it('si al recargar la sesión ya no estaba, pide entrar', async () => {
    const { de } = renderizarApp('/calendario', SIN_SESION, undefined, null, null, ABIERTO);
    expect(await screen.findByLabelText(/Tu contraseña|Contraseña/)).toBeInTheDocument();
    expect(guardado()).toBeNull();
    expect(de(SALIR)).toHaveLength(0);
  });

  it('si la sesión de quien mira termina, no queda nada abierto', async () => {
    let viva = true;
    const renovar = 'POST /api/v1/sesion/renovar';
    renderizarApp(
      RUTA_FICHA,
      conSoporte({
        [renovar]: (...args) =>
          viva
            ? // Vence enseguida: se renueva sola.
              exito({ tokenAcceso: 't', venceEn: new Date(Date.now() + 63_000).toISOString() })
            : (SIN_SESION[renovar]?.(...args) ?? error(401)),
        [ULTIMAS]: CON_SESION[renovar] ?? (() => error(404)),
      }),
    );
    await llenar();
    await franja();
    viva = false;
    await waitFor(
      () => {
        expect(screen.queryByRole('region', { name: 'Acceso de soporte' })).not.toBeInTheDocument();
      },
      { timeout: 8000 },
    );
    expect(guardado()).toBeNull();
  }, 12_000);
});

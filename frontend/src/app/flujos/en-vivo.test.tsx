import { cleanup, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Manejadores, renderizarApp } from './app-falsa';
import { CALENDARIO, conAncho, conCalendario, estadiaDe, habitacionDe } from './datos-calendario';

/** El WebSocket de la API: la prueba decide cuándo llega cada mensaje. */
function socketFalso() {
  const socket = {
    send: vi.fn(),
    close: vi.fn(),
    onopen: null as (() => void) | null,
    onmessage: null as ((evento: { data: string }) => void) | null,
    onclose: null as ((evento: { code: number }) => void) | null,
  };
  const abrir = vi.fn(() => socket as unknown as WebSocket);
  const decir = (mensaje: object) => {
    act(() => {
      socket.onmessage?.({ data: JSON.stringify(mensaje) });
    });
  };
  return { socket, abrir, decir };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function abrirCalendario(manejadores: Manejadores) {
  vi.stubGlobal('matchMedia', conAncho(90));
  const falso = socketFalso();
  const app = renderizarApp('/calendario', manejadores, undefined, null, falso.abrir);
  return { ...app, ...falso };
}

describe('cambios en vivo', () => {
  it('lo que hace otra persona aparece sin tocar nada, y la conexión lleva la sede y el token', async () => {
    let habitaciones = [habitacionDe('201')];
    const { socket, decir, de } = abrirCalendario({
      ...conCalendario([]),
      [CALENDARIO]: (...a) => conCalendario(habitaciones)[CALENDARIO]?.(...a) as never,
    });
    await screen.findByText('201');
    act(() => socket.onopen?.());
    expect(JSON.parse(String(socket.send.mock.calls[0]?.[0]))).toEqual({
      token: 't',
      sedeId: de(CALENDARIO)[0]?.sede,
    });
    habitaciones = [habitacionDe('201', [estadiaDe()])];
    decir({ tipo: 'lista' });
    expect(await screen.findByRole('button', { name: /^Luz Marina Pérez/ })).toBeVisible();
  });

  it('muchos avisos seguidos son una sola lectura, y los de otra pantalla no cuentan', async () => {
    const { decir, de } = abrirCalendario(conCalendario([habitacionDe('201')]));
    await screen.findByText('201');
    decir({ tipo: 'cambio', tema: 'limpieza' });
    for (let i = 0; i < 20; i += 1) decir({ tipo: 'cambio', tema: 'calendario' });
    await waitFor(() => {
      expect(de(CALENDARIO)).toHaveLength(2);
    });
    await new Promise((listo) => setTimeout(listo, 700));
    expect(de(CALENDARIO)).toHaveLength(2);
  });

  it('al salir de la pantalla la conexión se suelta', async () => {
    const { socket, enrutador } = abrirCalendario(conCalendario([habitacionDe('201')]));
    await screen.findByText('201');
    await act(() => enrutador.navigate({ to: '/' }));
    await waitFor(
      () => {
        expect(socket.close).toHaveBeenCalledOnce();
      },
      { timeout: 2_000 },
    );
  });
});

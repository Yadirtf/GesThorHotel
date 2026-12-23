import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { crearCanalWebSocket } from './canal-websocket';

const SEDE = 'sede-1';

interface SocketFalso {
  readonly send: Mock;
  readonly close: Mock;
  onopen: (() => void) | null;
  onmessage: ((evento: { readonly data: unknown }) => void) | null;
  onclose: ((evento: { readonly code: number }) => void) | null;
}

function armar(token: () => string | null = () => 't') {
  const sockets: SocketFalso[] = [];
  const canal = crearCanalWebSocket({
    abrirSocket: () => {
      const socket: SocketFalso = {
        send: vi.fn(),
        close: vi.fn(),
        onopen: null,
        onmessage: null,
        onclose: null,
      };
      sockets.push(socket);
      return socket;
    },
    tokenAcceso: token,
    azar: () => 1,
  });
  const oyente = () => ({ alCambiar: vi.fn(), alConectar: vi.fn() });
  const llega = (mensaje: unknown) => {
    sockets.at(-1)?.onmessage?.({
      data: typeof mensaje === 'string' ? mensaje : JSON.stringify(mensaje),
    });
  };
  return { canal, sockets, oyente, llega };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('crearCanalWebSocket', () => {
  it('manda el token en el primer mensaje y avisa lo que cambió', () => {
    const { canal, sockets, oyente, llega } = armar();
    const uno = oyente();
    canal.escuchar(SEDE, uno);
    sockets[0]?.onopen?.();
    expect(sockets[0]?.send).toHaveBeenCalledWith(JSON.stringify({ token: 't', sedeId: SEDE }));
    expect(uno.alConectar).not.toHaveBeenCalled();
    llega({ tipo: 'lista' });
    expect(uno.alConectar).toHaveBeenCalledWith(true);
    llega({ tipo: 'cambio', tema: 'limpieza' });
    for (const raro of ['no es json', { tipo: 'cambio', tema: 'pagos' }, { tipo: 'otro' }]) {
      llega(raro);
    }
    expect(uno.alCambiar).toHaveBeenCalledExactlyOnceWith('limpieza');
  });

  it('dos pantallas comparten conexión, y se cierra cuando ya nadie mira', () => {
    const { canal, sockets, oyente, llega } = armar();
    const dejarUno = canal.escuchar(SEDE, oyente());
    llega({ tipo: 'lista' });
    const dos = oyente();
    const dejarDos = canal.escuchar(SEDE, dos);
    expect(dos.alConectar).toHaveBeenCalledWith(true);
    expect(sockets).toHaveLength(1);
    dejarUno();
    dejarDos();
    canal.escuchar(SEDE, oyente())();
    vi.advanceTimersByTime(900);
    expect(sockets[0]?.close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(sockets[0]?.close).toHaveBeenCalledOnce();
    canal.escuchar(SEDE, oyente());
    expect(sockets).toHaveLength(2);
  });

  it('si se corta lo dice y vuelve sola, esperando cada vez más', () => {
    const { canal, sockets, oyente, llega } = armar();
    const uno = oyente();
    canal.escuchar(SEDE, uno);
    llega({ tipo: 'lista' });
    sockets[0]?.onclose?.({ code: 1006 });
    expect(uno.alConectar).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(1_000);
    expect(sockets).toHaveLength(2);
    sockets[1]?.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1_000);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(1_000);
    expect(sockets).toHaveLength(3);
  });

  it('sin permiso no insiste, y sin token espera a que la sesión lo tenga', () => {
    const negada = armar();
    negada.canal.escuchar(SEDE, negada.oyente());
    negada.sockets[0]?.onclose?.({ code: 4403 });
    vi.advanceTimersByTime(600_000);
    expect(negada.sockets).toHaveLength(1);

    let token: string | null = null;
    const { canal, sockets, oyente } = armar(() => token);
    canal.escuchar(SEDE, oyente());
    expect(sockets).toHaveLength(0);
    token = 't';
    vi.advanceTimersByTime(1_000);
    expect(sockets).toHaveLength(1);
  });
});

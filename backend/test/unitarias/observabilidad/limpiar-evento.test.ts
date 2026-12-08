import type { ErrorEvent } from '@sentry/node';
import { describe, expect, it } from 'vitest';
import { limpiarEvento } from '../../../src/compartido/infraestructura/observabilidad/limpiar-evento';

describe('limpiarEvento', () => {
  it('quita cabeceras, cookies, cuerpo, query, IP, usuario y datos de migas', () => {
    const evento = {
      type: undefined,
      message: 'falla',
      request: {
        method: 'POST',
        url: '/api/v1/huespedes?documento=123456',
        headers: { authorization: 'Bearer secreto', cookie: 'sesion=1' },
        cookies: { sesion: '1' },
        data: { nombre: 'Ana', documento: '123456' },
        query_string: 'documento=123456',
      },
      user: { ip_address: '203.0.113.7', email: 'ana@hotel.co' },
      breadcrumbs: [{ category: 'http', level: 'info', timestamp: 1, data: { url: '/x?token=1' } }],
      tags: { id_peticion: 'p-1' },
      server_name: 'srv-render-1',
      exception: {
        values: [
          {
            type: 'DrizzleQueryError',
            value: 'Failed query: insert into huespedes values ($1)\nparams: Ana,123456',
            stacktrace: { frames: [] },
          },
          { type: 'DatabaseError' },
        ],
      },
    } as unknown as ErrorEvent;

    const limpio = limpiarEvento(evento);

    expect(limpio.request).toEqual({ method: 'POST', url: '/api/v1/huespedes' });
    expect(limpio.user).toBeUndefined();
    expect(limpio.breadcrumbs).toEqual([
      { category: 'http', level: 'info', timestamp: 1, type: undefined },
    ]);
    expect(limpio.tags).toEqual({ id_peticion: 'p-1' });
    expect(limpio.server_name).toBeUndefined();
    expect(limpio.exception?.values).toEqual([
      {
        type: 'DrizzleQueryError',
        value: 'Failed query: insert into huespedes values ($1)',
        stacktrace: { frames: [] },
      },
      { type: 'DatabaseError' },
    ]);
    expect(JSON.stringify(limpio)).not.toMatch(/secreto|sesion|Ana|123456|203\.0\.113|ana@/);
  });

  it('deja igual un evento sin petición ni migas', () => {
    const limpio = limpiarEvento({ type: undefined, message: 'x' });
    expect(limpio).toEqual({
      type: undefined,
      message: 'x',
      user: undefined,
      breadcrumbs: undefined,
    });
  });
});

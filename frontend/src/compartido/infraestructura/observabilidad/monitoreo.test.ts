import type { ErrorEvent } from '@sentry/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { limpiarEvento, sanearMensaje, sinQuery } from './limpiar-evento';
import { iniciarMonitoreo } from './monitoreo';
import { iniciarSentry } from './sentry-navegador';

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  globalHandlersIntegration: vi.fn(() => 'globales'),
  linkedErrorsIntegration: vi.fn(() => 'enlazados'),
  dedupeIntegration: vi.fn(() => 'dedupe'),
}));
vi.mock('@sentry/browser', () => sentry);

describe('iniciarMonitoreo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sin DSN no inicia Sentry ni reporta', () => {
    const reportar = iniciarMonitoreo({ dsnSentry: undefined, nombre: 'production' });
    reportar(new Error('x'));
    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('con DSN carga Sentry aparte y reporta también los errores previos a la carga', async () => {
    const reportar = iniciarMonitoreo({
      dsnSentry: 'https://c@o1.ingest.sentry.io/2',
      nombre: 'production',
    });
    const error = new Error('antes de cargar');
    reportar(error);
    await vi.waitFor(() => {
      expect(sentry.captureException).toHaveBeenCalledWith(error);
    });
    expect(sentry.init).toHaveBeenCalledOnce();
  });

  it('inicia Sentry sin trazas ni datos personales', () => {
    const reportar = iniciarSentry('https://c@o1.ingest.sentry.io/2', 'production');
    expect(sentry.init).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        dsn: 'https://c@o1.ingest.sentry.io/2',
        environment: 'production',
        tracesSampleRate: 0,
        defaultIntegrations: false,
        integrations: ['globales', 'enlazados', 'dedupe'],
        beforeSend: limpiarEvento,
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        },
      }),
    );
    const opciones = sentry.init.mock.calls[0]?.[0] as { beforeBreadcrumb: () => unknown };
    expect(opciones.beforeBreadcrumb()).toBeNull();
    const error = new Error('falla');
    reportar(error);
    expect(sentry.captureException).toHaveBeenCalledWith(error);
  });
});

describe('limpiarEvento', () => {
  it('quita cabeceras, usuario, migas y la query de la URL', () => {
    const evento = {
      type: undefined,
      message: 'falla',
      request: {
        url: 'https://gesthor.app/huespedes?documento=123#ficha',
        headers: { Cookie: 'sesion=1' },
      },
      user: { ip_address: '203.0.113.7' },
      breadcrumbs: [{ message: 'Ana López' }],
    } as ErrorEvent;
    const limpio = limpiarEvento(evento);
    expect(limpio).toEqual({
      type: undefined,
      message: 'falla',
      request: { url: 'https://gesthor.app/huespedes' },
    });
  });

  it('sanea los mensajes de las excepciones', () => {
    const limpio = limpiarEvento({
      type: undefined,
      message: 'Falló\ndetalle',
      exception: {
        values: [
          { type: 'Error', value: 'No se guardó ana@hotel.co, doc 1032456789' },
          { type: 'Error' },
        ],
      },
    } as ErrorEvent);
    expect(limpio.message).toBe('Falló');
    expect(limpio.exception?.values).toEqual([
      { type: 'Error', value: 'No se guardó [correo], doc [número]' },
      { type: 'Error' },
    ]);
    expect(sanearMensaje('x'.repeat(300))).toHaveLength(201);
  });

  it('sin petición no agrega una', () => {
    expect(limpiarEvento({ type: undefined })).toEqual({ type: undefined });
    expect(sinQuery(undefined)).toBeUndefined();
  });
});

import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  anotarEmpresa,
  ejecutarConContexto,
} from '../../../src/compartido/infraestructura/observabilidad/contexto-peticion';
import { limpiarEvento } from '../../../src/compartido/infraestructura/observabilidad/limpiar-evento';
import { crearReportadorRegistro } from '../../../src/compartido/infraestructura/observabilidad/reportador-registro';
import { crearReportadorSentry } from '../../../src/compartido/infraestructura/observabilidad/reportador-sentry';

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  onUncaughtExceptionIntegration: vi.fn(() => 'excepciones'),
  onUnhandledRejectionIntegration: vi.fn(() => 'rechazos'),
  linkedErrorsIntegration: vi.fn(() => 'enlazados'),
  dedupeIntegration: vi.fn(() => 'dedupe'),
}));
vi.mock('@sentry/node', () => sentry);

describe('crearReportadorSentry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('inicia Sentry sin datos personales, sin trazas y con el filtro de eventos', () => {
    crearReportadorSentry({
      dsn: 'https://clave@o1.ingest.sentry.io/1',
      entorno: 'production',
      version: 'abc1234',
    });
    expect(sentry.init).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        dsn: 'https://clave@o1.ingest.sentry.io/1',
        environment: 'production',
        release: 'abc1234',
        tracesSampleRate: 0,
        defaultIntegrations: false,
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        },
        beforeSend: limpiarEvento,
        integrations: ['excepciones', 'rechazos', 'enlazados', 'dedupe'],
      }),
    );
    const opciones = sentry.init.mock.calls[0]?.[0] as { beforeBreadcrumb: () => unknown };
    expect(opciones.beforeBreadcrumb()).toBeNull();
  });

  it('etiqueta los errores con la petición, la empresa y la sede', () => {
    const reportador = crearReportadorSentry({
      dsn: 'https://c@o1.ingest.sentry.io/1',
      entorno: 'test',
      version: 'v',
    });
    const error = new Error('falla');
    ejecutarConContexto({ idPeticion: 'p-1' }, () => {
      anotarEmpresa('empresa-a', 'sede-1');
      reportador.reportarError(error);
    });
    expect(sentry.captureException).toHaveBeenCalledWith(error, {
      tags: { id_peticion: 'p-1', empresa_id: 'empresa-a', sede_id: 'sede-1' },
    });
  });

  it('envía las alertas como mensaje fatal con sus etiquetas', () => {
    const reportador = crearReportadorSentry({
      dsn: 'https://c@o1.ingest.sentry.io/1',
      entorno: 'test',
      version: 'v',
    });
    reportador.reportarAlerta('Tasa alta', { errores_5xx: 12 });
    expect(sentry.captureMessage).toHaveBeenCalledWith('Tasa alta', {
      level: 'fatal',
      tags: { errores_5xx: 12 },
    });
  });
});

describe('crearReportadorRegistro (sin SENTRY_DSN)', () => {
  it('deja las alertas en los logs y no repite los errores', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const reportador = crearReportadorRegistro();
    reportador.reportarError(new Error('ya registrado'));
    expect(error).not.toHaveBeenCalled();
    reportador.reportarAlerta('Tasa alta', { errores_5xx: 12 });
    expect(error).toHaveBeenCalledWith({ alerta: 'Tasa alta', errores_5xx: 12 });
  });
});

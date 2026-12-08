import * as Sentry from '@sentry/node';
import type {
  EtiquetasReporte,
  ReportadorErrores,
} from '../../aplicacion/puertos/reportador-errores';
import { camposDeContexto, contextoActual } from './contexto-peticion';
import { limpiarEvento } from './limpiar-evento';

export interface OpcionesSentry {
  readonly dsn: string;
  readonly entorno: string;
  readonly version: string;
}

/**
 * Reporta a Sentry solo errores (sin trazas de rendimiento ni datos personales).
 * Sin integraciones automáticas: nada se instrumenta ni se envía salvo lo que se reporta aquí
 * y las excepciones no capturadas del proceso.
 */
export function crearReportadorSentry(opciones: OpcionesSentry): ReportadorErrores {
  Sentry.init({
    dsn: opciones.dsn,
    environment: opciones.entorno,
    release: opciones.version,
    // Nada de usuario, cookies, cabeceras, cuerpos ni query string; limpiarEvento lo repite.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    defaultIntegrations: false,
    integrations: [
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.onUnhandledRejectionIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
    ],
    beforeSend: limpiarEvento,
    beforeBreadcrumb: () => null,
  });
  return {
    reportarError(error) {
      Sentry.captureException(error, { tags: camposDeContexto(contextoActual()) });
    },
    reportarAlerta(mensaje: string, etiquetas: EtiquetasReporte) {
      Sentry.captureMessage(mensaje, { level: 'fatal', tags: etiquetas });
    },
  };
}

import * as Sentry from '@sentry/node';
import type {
  EtiquetasReporte,
  ReportadorErrores,
} from '../../aplicacion/puertos/reportador-errores';
import { camposDeContexto, contextoActual } from './contexto-peticion';
import { LimiteReportes } from './limite-reportes';
import { limpiarEvento } from './limpiar-evento';

const REPORTES_POR_MINUTO = 30;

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
  const limite = new LimiteReportes(REPORTES_POR_MINUTO);
  return {
    reportarError(error) {
      // Un 500 repetible no debe agotar la cuota de Sentry y esconder las alertas.
      if (!limite.permitir(Date.now())) return;
      Sentry.captureException(error, { tags: camposDeContexto(contextoActual()) });
    },
    reportarAlerta(mensaje: string, etiquetas: EtiquetasReporte) {
      Sentry.captureMessage(mensaje, { level: 'fatal', tags: etiquetas });
    },
  };
}

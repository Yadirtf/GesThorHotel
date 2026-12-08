import {
  captureException,
  dedupeIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
} from '@sentry/browser';

import { limpiarEvento } from './limpiar-evento';

/**
 * Inicia Sentry solo con errores (sin trazas, repeticiones de sesión ni datos personales).
 * Se carga en un fragmento aparte y solo si hay DSN: sin Sentry no pesa en el paquete inicial.
 */
export function iniciarSentry(dsn: string, nombre: string): (error: unknown) => void {
  init({
    dsn,
    environment: nombre,
    tracesSampleRate: 0,
    defaultIntegrations: false,
    integrations: [globalHandlersIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: limpiarEvento,
    beforeBreadcrumb: () => null,
  });
  return (error) => {
    captureException(error);
  };
}

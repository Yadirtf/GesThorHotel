import { Logger } from '@nestjs/common';
import type { ReportadorErrores } from '../../aplicacion/puertos/reportador-errores';

/**
 * Sin SENTRY_DSN (desarrollo, pruebas o mientras se configura) las alertas quedan en los logs.
 * Los errores ya los registra FiltroErrores, así que aquí no se repiten.
 */
export function crearReportadorRegistro(): ReportadorErrores {
  const registro = new Logger('Alertas');
  return {
    reportarError: () => undefined,
    reportarAlerta(mensaje, etiquetas) {
      registro.error({ alerta: mensaje, ...etiquetas });
    },
  };
}

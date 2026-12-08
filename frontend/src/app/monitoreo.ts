import { leerEntorno } from '@/compartido/infraestructura/configuracion/entorno';
import {
  iniciarMonitoreo,
  type ReportarError,
} from '@/compartido/infraestructura/observabilidad/monitoreo';

/** Si la configuración es inválida, App ya lo muestra en pantalla; aquí no se reporta nada. */
export function crearReportador(fuenteEntorno: Record<string, unknown>): ReportarError {
  const entorno = leerEntorno(fuenteEntorno);
  return entorno.ok ? iniciarMonitoreo(entorno.valor) : () => undefined;
}

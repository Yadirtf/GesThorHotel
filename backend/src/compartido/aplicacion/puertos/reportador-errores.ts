/** Datos que acompañan un reporte. Nunca datos personales: solo identificadores técnicos. */
export type EtiquetasReporte = Readonly<Record<string, string | number>>;

/**
 * Envía errores y alertas a un servicio de monitoreo (Sentry en producción).
 * La implementación quita cabeceras, cuerpos, query string e IP antes de enviar.
 */
export interface ReportadorErrores {
  reportarError(error: unknown): void;
  reportarAlerta(mensaje: string, etiquetas: EtiquetasReporte): void;
}

export const REPORTADOR_ERRORES = Symbol('ReportadorErrores');

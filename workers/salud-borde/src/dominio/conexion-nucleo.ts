/** Cómo ve el borde al núcleo tras una petición firmada. */
export type EstadoConexion =
  'conectado' | 'firma-rechazada' | 'nucleo-con-fallas' | 'sin-respuesta';

export interface ComprobacionConexion {
  readonly estado: EstadoConexion;
  readonly duracionMs: number;
}

/**
 * Regla: el canal está sano solo si el núcleo respondió 200 con `estado: "ok"`. Un 401 significa que
 * los secretos del borde y del núcleo no coinciden; cualquier otra respuesta, que el núcleo falla.
 */
export function clasificarRespuesta(estadoHttp: number, cuerpo: unknown): EstadoConexion {
  if (estadoHttp === 401) return 'firma-rechazada';
  const ok =
    estadoHttp === 200 &&
    typeof cuerpo === 'object' &&
    cuerpo !== null &&
    (cuerpo as { estado?: unknown }).estado === 'ok';
  return ok ? 'conectado' : 'nucleo-con-fallas';
}

export const conexionSana = (comprobacion: ComprobacionConexion): boolean =>
  comprobacion.estado === 'conectado';

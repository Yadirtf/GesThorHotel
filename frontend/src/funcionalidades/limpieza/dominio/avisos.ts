import type { CambioEstado, ErrorLimpieza, EstadoLimpieza } from './estado-limpieza';

/** Lo último que pasó con un cambio, para la barra de abajo. */
export type Aviso =
  | { readonly tipo: 'hecho' | 'deshecho'; readonly cambio: CambioEstado }
  /** `ahora`: cómo la dejó la otra persona; null si no se alcanzó a saber. */
  | { readonly tipo: 'cambio-otro'; readonly numero: string; readonly ahora: EstadoLimpieza | null }
  | { readonly tipo: 'no-esta' | 'no-es-tuya' | 'sin-permiso'; readonly numero: string };

export interface EstadoCambios {
  readonly enCurso: readonly CambioEstado[];
  /** Sin guardar por un corte: esperan un «Reintentar» y no los tapa un aviso posterior. */
  readonly fallidos: readonly CambioEstado[];
  readonly ultimo: Aviso | null;
}

export const SIN_CAMBIOS: EstadoCambios = { enCurso: [], fallidos: [], ultimo: null };

export type Suceso =
  | { readonly tipo: 'empieza'; readonly cambio: CambioEstado }
  | { readonly tipo: 'termina'; readonly cambio: CambioEstado; readonly aviso: Aviso }
  | { readonly tipo: 'falla'; readonly cambio: CambioEstado }
  | { readonly tipo: 'cerrar' };

const sin = (cambios: readonly CambioEstado[], { habitacionId }: CambioEstado) =>
  cambios.filter((c) => c.habitacionId !== habitacionId);

export function reducirCambios(previo: EstadoCambios, suceso: Suceso): EstadoCambios {
  const { enCurso, fallidos, ultimo } = previo;
  switch (suceso.tipo) {
    case 'empieza':
      return {
        enCurso: [...sin(enCurso, suceso.cambio), suceso.cambio],
        fallidos: sin(fallidos, suceso.cambio),
        ultimo: null,
      };
    case 'termina':
      return { enCurso: sin(enCurso, suceso.cambio), fallidos, ultimo: suceso.aviso };
    case 'falla':
      return {
        enCurso: sin(enCurso, suceso.cambio),
        fallidos: [...sin(fallidos, suceso.cambio), suceso.cambio],
        ultimo,
      };
    case 'cerrar':
      // La barra ya nombró los fallidos: cerrarla los descarta todos.
      return { ...previo, fallidos: [], ultimo: null };
  }
}

/** Qué contarle a la persona según lo que respondió la API; null si es un corte que se puede reintentar. */
export function avisoDeError(
  { tipo }: ErrorLimpieza,
  numero: string,
  ahora: EstadoLimpieza | null,
): Aviso | null {
  if (tipo === 'cambio-otro') return { tipo, numero, ahora };
  if (tipo === 'otro-dia') return { tipo: 'cambio-otro', numero, ahora };
  return tipo === 'no-esta' || tipo === 'no-es-tuya' || tipo === 'sin-permiso'
    ? { tipo, numero }
    : null;
}

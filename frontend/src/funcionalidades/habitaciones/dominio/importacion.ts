import type { ErrorArchivo } from './hoja';

/** Una habitación lista para crear, con el nombre del tipo y del piso como quedarán. */
export interface FilaPorCrear {
  /** Su número en el Excel; no se envía. */
  readonly fila: number;
  readonly numero: string;
  readonly tipo: string;
  readonly piso: string | null;
}

export interface FalloImportacion {
  /** Lo que decía la celda; null si el problema es de toda la lista. */
  readonly valor: string | null;
  readonly mensaje: string;
}

/** Una lista enviada (#78). La API la crea completa o no crea nada. */
export interface Importacion {
  readonly importacionId: string;
  readonly estado: 'pendiente' | 'lista' | 'fallida';
  readonly cuantas: number;
  readonly creadas: number | null;
  /** Lleva más de lo normal: se puede volver a enviar sin que se repita ninguna. */
  readonly demorada: boolean;
  readonly fallos: readonly FalloImportacion[];
}

export type ErrorLectura = ErrorArchivo | 'sin-columnas' | 'sin-filas' | 'sin-conexion';

/**
 * - filas: el inventario cambió después de revisarlas; `filas` dice cuáles (posición en lo enviado) y por qué.
 * - en-curso: ya se está creando otra lista en la sede.
 */
export type ErrorImportacion =
  | { readonly tipo: 'filas'; readonly filas: readonly (FalloImportacion & { posicion: number })[] }
  | {
      readonly tipo:
        'en-curso' | 'ya-existen' | 'no-encontrada' | 'sin-permiso' | 'sin-conexion' | 'inesperado';
    };

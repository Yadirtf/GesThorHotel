/** Lo último que se mandó de algo que no se edita: un pago, un consumo, una anulación. */
export interface Intento<P, E extends string = string> {
  readonly pedido: P;
  /** null: esperando la respuesta. */
  readonly error: E | null;
  /** Desde cuándo no se sabe si quedó, en milisegundos; null si la API ya lo dijo. */
  readonly dudaDesde: number | null;
  /** La API dijo que sí: lo que otra persona cambie después no lo quita. */
  readonly quedo?: boolean;
}

const INCIERTOS: ReadonlySet<string> = new Set(['sin-conexion', 'inesperado']);

/** La API los da antes de mirar lo guardado: no aclaran si el intento anterior quedó. */
const SIN_MIRAR: ReadonlySet<string> = new Set(['muy-seguido', 'sin-permiso', 'pide-contrasena']);

export const alEnviar = <P, E extends string>(
  previo: Intento<P, E> | null,
  pedido: P,
): Intento<P, E> => ({ pedido, error: null, dudaDesde: previo?.dudaDesde ?? null });

export function alFallar<P, E extends string>(
  intento: Intento<P, E>,
  error: E,
  ahora: number,
): Intento<P, E> {
  if (INCIERTOS.has(error)) return { ...intento, error, dudaDesde: ahora };
  if (intento.dudaDesde !== null && SIN_MIRAR.has(error)) return { ...intento, error };
  return { ...intento, error, dudaDesde: null };
}

/** Hasta volver a leer después del fallo no se sabe si quedó. La relectura puede salir en el mismo milisegundo. */
export const enDuda = (intento: Intento<unknown> | null, leidoEn: number): boolean =>
  intento !== null && intento.dudaDesde !== null && leidoEn < intento.dudaDesde;

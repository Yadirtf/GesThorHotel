/**
 * Resultado de una operación que puede fallar de forma esperada.
 * El dominio y la aplicación devuelven Resultado en vez de lanzar excepciones;
 * las excepciones quedan para fallas técnicas.
 */
export type Resultado<T, E> = Exito<T> | Fallo<E>;

export interface Exito<T> {
  readonly ok: true;
  readonly valor: T;
}

export interface Fallo<E> {
  readonly ok: false;
  readonly error: E;
}

export const exito = <T>(valor: T): Exito<T> => ({ ok: true, valor });

export const fallo = <E>(error: E): Fallo<E> => ({ ok: false, error });

/** Transforma el valor de un resultado exitoso; deja pasar el error sin tocarlo. */
export function mapearResultado<T, U, E>(
  resultado: Resultado<T, E>,
  transformar: (valor: T) => U,
): Resultado<U, E> {
  return resultado.ok ? exito(transformar(resultado.valor)) : resultado;
}

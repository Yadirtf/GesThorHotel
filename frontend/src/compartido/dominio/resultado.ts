/**
 * Resultado de una operación que puede fallar, sin lanzar excepciones.
 * Obliga a quien lo recibe a tratar el caso de error de forma explícita.
 */
export type Resultado<T, E> =
  { readonly ok: true; readonly valor: T } | { readonly ok: false; readonly error: E };

export function exito<T>(valor: T): Resultado<T, never> {
  return { ok: true, valor };
}

export function fallo<E>(error: E): Resultado<never, E> {
  return { ok: false, error };
}

/** Transforma el valor de un resultado exitoso; deja pasar el error sin tocarlo. */
export function mapearResultado<T, U, E>(
  resultado: Resultado<T, E>,
  transformar: (valor: T) => U,
): Resultado<U, E> {
  return resultado.ok ? exito(transformar(resultado.valor)) : resultado;
}

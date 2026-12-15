/**
 * Tope suave por correo desde cualquier IP (#153, ADR-0012). El freno por pareja correo e IP no detiene a
 * quien reparte los intentos entre muchas IP; bloquear el correo sí dejaría a cualquiera dejar fuera al dueño
 * a propósito. Por eso, pasado el tope, la cuenta sigue abierta pero cada intento pide Turnstile.
 */
export const TOPE_INTENTOS_CORREO = 10;
/** Los intentos se olvidan una hora después del último: un ataque lento no se libra del reto. */
export const OLVIDO_TOPE_MS = 60 * 60_000;
/** Tope del contador (la tabla lo exige). */
export const INTENTOS_MAXIMOS_CORREO = 100_000;

/** Tras contar este intento, ¿hay que pedir el reto antes de mirar la contraseña? */
export const pideVerificacion = (intentos: number): boolean => intentos > TOPE_INTENTOS_CORREO;

/** Intentos tras sumar uno, olvidando los anteriores si el último fue hace más de una hora. */
export function sumarIntento(
  previo: { readonly intentos: number; readonly ultimoIntento: Date } | null,
  ahora: Date,
): number {
  if (!previo || ahora.getTime() - previo.ultimoIntento.getTime() > OLVIDO_TOPE_MS) return 1;
  return Math.min(previo.intentos + 1, INTENTOS_MAXIMOS_CORREO);
}

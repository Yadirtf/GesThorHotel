// Solo ASCII visible: evita cuentas homógrafas (vıctima@ frente a victima@) y que lower() de PostgreSQL
// y toLowerCase() difieran. Un dominio con tildes se escribe en punycode (xn--).
const FORMA = /^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$/;
const MAXIMO = 254;

/** Un correo en minúsculas y sin espacios alrededor; null si no lo es. Cada módulo pone su error. */
export function normalizarCorreo(texto: string): string | null {
  const correo = texto.trim().toLowerCase();
  return correo.length <= MAXIMO && FORMA.test(correo) ? correo : null;
}

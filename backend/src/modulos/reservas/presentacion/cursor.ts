const NUMERO = /^[1-9]\d{0,9}$/;
const MAXIMO = 2_147_483_647;

/** Opaco para quien lo recibe, sin firma: solo dice por dónde seguir, y RLS decide qué se ve (ADR-0016). */
export const escribirCursor = (numero: number): string =>
  Buffer.from(String(numero)).toString('base64url');

/** null si no es uno nuestro. */
export function leerCursor(cursor: string): number | null {
  const texto = Buffer.from(cursor, 'base64url').toString('utf8');
  if (!NUMERO.test(texto) || Number(texto) > MAXIMO) return null;
  return Number(texto);
}

const NUMERO = /^[1-9]\d{0,9}$/;
const MAXIMO = 2_147_483_647;

/** Opaco para quien lo recibe, sin firma: solo dice por dónde seguir, y RLS decide qué se ve (ADR-0016). */
export const escribirCursor = (numero: number): string =>
  Buffer.from(String(numero)).toString('base64url');

/** null si no es uno nuestro. */
export const leerCursor = (cursor: string): number | null =>
  leerNumeroDeReserva(Buffer.from(cursor, 'base64url').toString('utf8'));

/** null si no puede ser el número de una reserva. */
export function leerNumeroDeReserva(texto: string): number | null {
  if (!NUMERO.test(texto) || Number(texto) > MAXIMO) return null;
  return Number(texto);
}

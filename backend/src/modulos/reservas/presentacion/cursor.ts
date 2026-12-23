import { leerNumeroDeReserva } from './numero-de-reserva';

/** Opaco para quien lo recibe, sin firma: solo dice por dónde seguir, y RLS decide qué se ve (ADR-0016). */
export const escribirCursor = (numero: number): string =>
  Buffer.from(String(numero)).toString('base64url');

/** null si no es uno nuestro. */
export const leerCursor = (cursor: string): number | null =>
  leerNumeroDeReserva(Buffer.from(cursor, 'base64url').toString('utf8'));

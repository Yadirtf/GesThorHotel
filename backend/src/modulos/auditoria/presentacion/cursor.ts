import { z } from 'zod';
import type { Posicion } from '../aplicacion/puertos/registro-actividad';
import { PRIMERA_FECHA, ULTIMA_FECHA } from '../dominio/periodo';

// Fuera de las fechas que se consultan no hay cursor nuestro, y PostgreSQL no admite el año 0.
const instante = z.iso
  .datetime({ precision: 3 })
  .refine((e) => e >= PRIMERA_FECHA && e.slice(0, 10) <= ULTIMA_FECHA);
const contenido = z.strictObject({ e: instante, i: z.uuid() });

/** Opaco para quien lo recibe, sin firma: solo dice por dónde seguir, y RLS decide qué se ve (ADR-0016). */
export const escribirCursor = ({ ocurridoEn, id }: Posicion): string =>
  Buffer.from(JSON.stringify({ e: ocurridoEn.toISOString(), i: id })).toString('base64url');

/** null si no es uno nuestro. */
export function leerCursor(cursor: string): Posicion | null {
  try {
    const leido = contenido.safeParse(
      JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')),
    );
    return leido.success ? { ocurridoEn: new Date(leido.data.e), id: leido.data.i } : null;
  } catch {
    return null;
  }
}

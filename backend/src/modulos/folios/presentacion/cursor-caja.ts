import { z } from 'zod';
import type { PosicionTurno } from '../aplicacion/puertos/caja';

// PostgreSQL no admite el año 0, y ninguna caja es de antes de que existiera la app.
const contenido = z.strictObject({
  e: z.iso.datetime({ precision: 3 }).refine((e) => e >= '2025' && e < '2200'),
  i: z.uuid(),
});

/** Opaco para quien lo recibe, sin firma: solo dice por dónde seguir, y RLS decide qué se ve (ADR-0016). */
export const escribirCursor = ({ abiertoEn, id }: PosicionTurno): string =>
  Buffer.from(JSON.stringify({ e: abiertoEn.toISOString(), i: id })).toString('base64url');

/** null si no es uno nuestro. */
export function leerCursor(cursor: string): PosicionTurno | null {
  try {
    const leido = contenido.safeParse(
      JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')),
    );
    return leido.success ? { abiertoEn: new Date(leido.data.e), id: leido.data.i } : null;
  } catch {
    return null;
  }
}

export const esquemaCursor = z
  .string()
  .max(200)
  .transform((texto, ctx) => {
    const posicion = leerCursor(texto);
    if (posicion) return posicion;
    ctx.addIssue({ code: 'custom', message: 'Vuelve a cargar la lista' });
    return z.NEVER;
  });

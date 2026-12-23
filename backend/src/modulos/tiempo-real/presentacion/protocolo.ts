import { z } from 'zod';

export const RUTA_TIEMPO_REAL = '/api/v1/tiempo-real';

/** Por qué se cierra una conexión. La app decide con esto si vuelve a intentar (ADR-0023). */
export const CIERRE = {
  /** Se apaga la instancia o la conexión cumplió su tiempo: vuelve a conectar. */
  VUELVE: 1001,
  FALLO: 1011,
  MENSAJE_INVALIDO: 4400,
  SIN_SESION: 4401,
  SIN_PERMISO: 4403,
  DEMASIADAS: 4429,
} as const;

/** El único mensaje que se acepta, y una sola vez. El token va aquí y no en la dirección, que queda en registros. */
const esquemaEntrada = z.strictObject({
  token: z
    .string()
    .max(2_048)
    .regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/),
  sedeId: z.uuid(),
});
export type EntradaTiempoReal = z.infer<typeof esquemaEntrada>;

export function leerEntrada(texto: string): EntradaTiempoReal | null {
  try {
    return esquemaEntrada.safeParse(JSON.parse(texto)).data ?? null;
  } catch {
    return null;
  }
}

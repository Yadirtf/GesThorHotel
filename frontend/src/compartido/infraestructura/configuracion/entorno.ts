import { z } from 'zod';

import { exito, fallo, type Resultado } from '@gesthor/dominio';

/** Configuración pública del frontend. Todo lo que viene de VITE_ es visible en el navegador. */
export interface Entorno {
  readonly urlApi: string;
  /** DSN público de Sentry; sin él no se reportan errores. */
  readonly dsnSentry: string | undefined;
  /** Clave pública del sitio de Cloudflare Turnstile (#153); sin ella no se pinta el reto. */
  readonly sitioTurnstile: string | undefined;
  /** Nombre del ambiente para los reportes (development, production...). */
  readonly nombre: string;
}

const esquemaEntorno = z.object({
  VITE_API_URL: z
    .url({ protocol: /^https?$/, error: 'debe ser una URL http(s) válida' })
    .transform((url) => url.replace(/\/+$/, '')),
  VITE_SENTRY_DSN: z
    .url({ protocol: /^https$/, error: 'debe ser una URL https válida' })
    .optional()
    .or(z.literal('').transform(() => undefined)),
  VITE_TURNSTILE_SITIO: z
    .string()
    .regex(/^[\w-]{10,100}$/, { error: 'no parece una clave de sitio de Turnstile' })
    .optional()
    .or(z.literal('').transform(() => undefined)),
  MODE: z.string().default('production'),
});

/**
 * Lee y valida las variables de entorno. Devuelve un mensaje claro si falta
 * alguna o tiene un formato inválido, para mostrarlo al arrancar.
 */
export function leerEntorno(fuente: Record<string, unknown>): Resultado<Entorno, string> {
  const analisis = esquemaEntorno.safeParse(fuente);
  if (!analisis.success) {
    const detalle = analisis.error.issues
      .map((problema) => `${problema.path.join('.')}: ${problema.message}`)
      .join('; ');
    return fallo(
      `Configuración inválida del frontend (${detalle}). Define VITE_API_URL en .env.local; mira .env.example.`,
    );
  }
  const { VITE_API_URL, VITE_SENTRY_DSN, VITE_TURNSTILE_SITIO, MODE } = analisis.data;
  return exito({
    urlApi: VITE_API_URL,
    dsnSentry: VITE_SENTRY_DSN,
    sitioTurnstile: VITE_TURNSTILE_SITIO,
    nombre: MODE,
  });
}

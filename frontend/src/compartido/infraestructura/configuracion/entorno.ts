import { z } from 'zod';

import { exito, fallo, type Resultado } from '@/compartido/dominio/resultado';

/** Configuración pública del frontend. Todo lo que viene de VITE_ es visible en el navegador. */
export interface Entorno {
  readonly urlApi: string;
}

const esquemaEntorno = z.object({
  VITE_API_URL: z
    .url({ protocol: /^https?$/, error: 'debe ser una URL http(s) válida' })
    .transform((url) => url.replace(/\/+$/, '')),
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
  return exito({ urlApi: analisis.data.VITE_API_URL });
}

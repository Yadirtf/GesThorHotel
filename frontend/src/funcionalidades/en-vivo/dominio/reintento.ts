/** Con lo que la API cierra una conexión (ADR-0023). */
const MENSAJE_INVALIDO = 4400;
const SIN_PERMISO = 4403;
const DEMASIADAS = 4429;

const MAXIMA_MS = 30_000;
const DEMASIADAS_MS = 120_000;

/**
 * Cuánto esperar antes de volver a conectar; null: no sirve insistir. El azar evita que, tras un despliegue, todos los
 * equipos del hotel vuelvan en el mismo instante.
 */
export function esperaParaVolver(
  codigo: number,
  fallosSeguidos: number,
  azar: () => number,
): number | null {
  if (codigo === MENSAJE_INVALIDO || codigo === SIN_PERMISO) return null;
  if (codigo === DEMASIADAS) return DEMASIADAS_MS * (1 + azar());
  return Math.min(MAXIMA_MS, 1_000 * 2 ** fallosSeguidos) * (0.5 + azar() / 2);
}

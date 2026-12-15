/**
 * Freno a la fuerza bruta por pareja correo e IP (ADR-0012): tras 5 fallos seguidos, cada fallo nuevo bloquea
 * 1, 2, 4, 8 y como máximo 15 minutos. Los fallos se olvidan tras 15 minutos sin otro fallo. Un acierto lo
 * limpia. Bloquear a un tercero a propósito queda acotado a esos 15 minutos y a esa IP.
 */
export interface EstadoFreno {
  readonly fallos: number;
  readonly ultimoFallo: Date;
  readonly bloqueadoHasta: Date | null;
}

export const FALLOS_ANTES_DE_FRENAR = 5;
const MINUTO_MS = 60_000;
export const OLVIDO_MS = 15 * MINUTO_MS;
export const BLOQUEO_MAXIMO_MS = 15 * MINUTO_MS;
/** Tope del contador (la tabla lo exige); el bloqueo ya es el máximo mucho antes. */
const FALLOS_MAXIMOS = 1000;

/** Hasta cuándo está bloqueado, o null si puede intentar. */
export function bloqueoVigente(estado: EstadoFreno | null, ahora: Date): Date | null {
  const hasta = estado?.bloqueadoHasta;
  return hasta && hasta.getTime() > ahora.getTime() ? hasta : null;
}

export function registrarFallo(estado: EstadoFreno | null, ahora: Date): EstadoFreno {
  const olvidado = !estado || ahora.getTime() - estado.ultimoFallo.getTime() > OLVIDO_MS;
  const fallos = Math.min(olvidado ? 1 : estado.fallos + 1, FALLOS_MAXIMOS);
  if (fallos < FALLOS_ANTES_DE_FRENAR) return { fallos, ultimoFallo: ahora, bloqueadoHasta: null };
  const exponente = Math.min(fallos - FALLOS_ANTES_DE_FRENAR, 4);
  const duracion = Math.min(2 ** exponente * MINUTO_MS, BLOQUEO_MAXIMO_MS);
  return { fallos, ultimoFallo: ahora, bloqueadoHasta: new Date(ahora.getTime() + duracion) };
}

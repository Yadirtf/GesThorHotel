import type { EstadoFreno } from '../../dominio/freno-acceso';

/**
 * Fallos de acceso por pareja correo e IP (la IPv6 ya llega como su /64). La clave nunca guarda el correo en
 * claro. Cada intento se cuenta antes de comprobar la contraseña y en una sola operación atómica: así una
 * ráfaga de intentos en paralelo cuenta como lo que es y no como uno solo.
 */
export interface RepositorioFrenos {
  leer(correo: string, ip: string): Promise<EstadoFreno | null>;
  /** Suma este intento (olvidando los fallos de hace más de `olvidoMs`) y devuelve cuántos van seguidos. */
  contarIntento(correo: string, ip: string, ahora: Date, olvidoMs: number): Promise<number>;
  bloquear(correo: string, ip: string, hasta: Date): Promise<void>;
  limpiar(correo: string, ip: string): Promise<void>;
}

export const REPOSITORIO_FRENOS = Symbol('RepositorioFrenos');

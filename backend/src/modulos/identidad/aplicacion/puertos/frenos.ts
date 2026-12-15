import type { EstadoFreno, IntentoContado } from '../../dominio/freno-acceso';

/**
 * Fallos de acceso por pareja correo e IP (la IPv6 ya llega como su /64). La clave nunca guarda el correo en
 * claro. Cada intento se cuenta antes de comprobar la contraseña y en una sola operación atómica: así una
 * ráfaga de intentos en paralelo cuenta como lo que es y no como uno solo.
 */
export interface RepositorioFrenos {
  leer(correo: string, ip: string): Promise<EstadoFreno | null>;
  /**
   * Comprueba el bloqueo, suma el intento y abre el bloqueo que toque, todo en un solo paso atómico
   * (`contarIntento` del dominio). Si ya estaba bloqueado no cuenta nada y la contraseña ni se mira.
   */
  contarIntento(correo: string, ip: string, ahora: Date): Promise<IntentoContado>;
  limpiar(correo: string, ip: string): Promise<void>;
}

export const REPOSITORIO_FRENOS = Symbol('RepositorioFrenos');

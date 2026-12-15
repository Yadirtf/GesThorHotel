/**
 * Intentos de inicio de sesión por correo desde cualquier IP (plataforma.topes_correo, rol gesthor_sesion).
 * La clave nunca guarda el correo en claro.
 */
export interface RepositorioTopes {
  /** Suma el intento en un solo paso atómico (`sumarIntento` del dominio) y devuelve el total. */
  contar(correo: string, ahora: Date): Promise<number>;
  /** Un acierto descuenta su propio intento: entrar bien no acerca a nadie al tope. */
  descontar(correo: string): Promise<void>;
}

export const REPOSITORIO_TOPES = Symbol('RepositorioTopes');

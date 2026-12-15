/** Formulario donde se resolvió el reto: un token de un formulario no sirve en el otro. */
export type AccionVerificada = 'registro' | 'sesion';

/**
 * Comprueba que quien envía un formulario público es una persona (Cloudflare Turnstile en infraestructura,
 * #153). Lo usan el registro de hoteles (siempre) y el inicio de sesión (tras el tope suave por correo).
 */
export interface VerificadorHumano {
  /**
   * true si el token es auténtico, no se había usado, viene de un origen de la app y de esa acción. Con
   * token null responde false, salvo fuera de producción sin Turnstile configurado.
   */
  verificar(token: string | null, ip: string, accion: AccionVerificada): Promise<boolean>;
}

/**
 * null en producción sin TURNSTILE_SECRETO: entonces el registro no puede abrirse (lo exige la configuración)
 * y el inicio de sesión no aplica el tope suave por correo, solo el freno por pareja (ADR-0012, #153).
 */
export const VERIFICADOR_HUMANO = Symbol('VerificadorHumano');

/** Turnstile emite tokens de hasta 2048 caracteres; los esquemas no aceptan más y uno más largo no se envía. */
export const LARGO_MAXIMO_TOKEN = 2048;

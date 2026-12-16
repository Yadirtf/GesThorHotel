/** Quién tiene la sesión abierta en esta pestaña. */
export interface Perfil {
  readonly nombre: string;
  readonly correo: string;
  readonly empresaId: string;
}

/** Sesión activa: quién es y hasta cuándo vale su token de acceso (luego se renueva solo). */
export interface SesionActiva {
  readonly perfil: Perfil;
  readonly venceEn: Date;
}

export interface CredencialesEntrada {
  /** Correo, o usuario corto para el personal sin correo (ana.centro). */
  readonly identificador: string;
  readonly contrasena: string;
  /** Token de Turnstile: solo tras pasar el tope de intentos de esa cuenta (#153). */
  readonly verificacionHumana?: string;
}

/**
 * Por qué no se pudo entrar o seguir dentro. `bloqueada` y `sin-acceso` traen el mensaje de la API, que
 * dice cuánto esperar o qué hacer; los demás tienen texto propio en la pantalla.
 */
export type ErrorSesion =
  | { readonly tipo: 'credenciales' }
  | { readonly tipo: 'bloqueada'; readonly mensaje: string }
  | { readonly tipo: 'sin-acceso'; readonly mensaje: string }
  | { readonly tipo: 'elegir-empresa' }
  | { readonly tipo: 'reintentar' }
  | { readonly tipo: 'verificacion' }
  | { readonly tipo: 'saturado' }
  | { readonly tipo: 'terminada' }
  | { readonly tipo: 'no-disponible' }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

const MARGEN_MS = 60_000;
const MINIMO_MS = 5_000;

/** Cuánto esperar para renovar: un minuto antes de que venza el token, y nunca menos de 5 segundos. */
export function esperaParaRenovar(venceEn: Date, ahora: Date): number {
  return Math.max(MINIMO_MS, venceEn.getTime() - ahora.getTime() - MARGEN_MS);
}

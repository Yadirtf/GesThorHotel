/** Cómo está la verificación en dos pasos de quien tiene la sesión (#176). */
export interface EstadoVerificacion {
  readonly activa: boolean;
  readonly activadaEn: Date | null;
  readonly codigosRestantes: number;
  /** Su rol la exige: no se puede quitar (y la pantalla no lo ofrece). */
  readonly exigida: boolean;
}

/** Con cuántos códigos de recuperación conviene avisar que genere otros. */
export const POCOS_CODIGOS = 3;

/** Contraseña y código otra vez: una sesión abierta en un equipo ajeno no basta para cambiar la verificación. */
export interface Identidad {
  readonly contrasena: string;
  readonly codigo:
    | { readonly tipo: 'app'; readonly codigo: string }
    | { readonly tipo: 'recuperacion'; readonly codigo: string };
}

/** El celular nuevo por conectar: el secreto se ve esta única vez. */
export interface CambioCelular {
  readonly desafio: string;
  readonly secreto: string;
  readonly uri: string;
}

/**
 * Por qué no se pudo. `identidad` nunca dice si falló la contraseña o el código. `rechazado` trae el mensaje
 * de la API, ya escrito para el personal (por ejemplo, por qué no se puede restablecer a alguien).
 */
export type ErrorVerificacion =
  | { readonly tipo: 'identidad' }
  /** Su rol no la pide y nunca la conectó: no es un error, la pantalla lo explica. */
  | { readonly tipo: 'sin-verificacion' }
  | { readonly tipo: 'bloqueada'; readonly mensaje: string }
  | { readonly tipo: 'codigo-invalido' }
  | { readonly tipo: 'cambio-vencido' }
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'no-disponible' }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

export type CodigoErrorSesion =
  | 'sesion.credenciales_invalidas'
  | 'sesion.bloqueada'
  | 'sesion.verificacion_requerida'
  | 'sesion.sin_acceso'
  | 'sesion.elegir_empresa'
  | 'sesion.reintentar'
  | 'sesion.invalida'
  | 'sesion.no_configurada'
  | 'sesion.codigo_invalido'
  | 'sesion.desafio_invalido'
  | 'sesion.segundo_factor_activo';

export interface ErrorSesion extends ErrorDominio<CodigoErrorSesion> {
  /** Solo en sesion.bloqueada: segundos que faltan para volver a intentar. */
  readonly segundos?: number;
}

/** Mensajes para la persona. Nunca dicen si el correo o el usuario existen. */
export const erroresSesion = {
  credencialesInvalidas: (): ErrorSesion =>
    errorDominio(
      'sesion.credenciales_invalidas',
      'El correo o usuario y la contraseña no coinciden',
    ),
  bloqueada: (segundos: number): ErrorSesion => ({
    ...errorDominio(
      'sesion.bloqueada',
      `Por seguridad, espera ${textoEspera(segundos)} antes de volver a intentar`,
    ),
    segundos,
  }),
  verificacionRequerida: (): ErrorSesion =>
    errorDominio(
      'sesion.verificacion_requerida',
      'Por seguridad, confirma que no eres un robot y vuelve a intentar',
    ),
  sinAcceso: (): ErrorSesion =>
    errorDominio(
      'sesion.sin_acceso',
      'Tu acceso está desactivado. Pídele al administrador del hotel que lo revise',
    ),
  elegirEmpresa: (): ErrorSesion =>
    errorDominio('sesion.elegir_empresa', 'Elige con qué hotel quieres entrar'),
  reintentar: (): ErrorSesion =>
    errorDominio('sesion.reintentar', 'La sesión se acaba de renovar en otra pestaña'),
  invalida: (): ErrorSesion =>
    errorDominio('sesion.invalida', 'Tu sesión terminó. Vuelve a entrar'),
  noConfigurada: (): ErrorSesion =>
    errorDominio('sesion.no_configurada', 'El inicio de sesión no está disponible por ahora'),
  codigoInvalido: (): ErrorSesion =>
    errorDominio(
      'sesion.codigo_invalido',
      'El código no coincide. Revisa que sea el que muestra ahora tu app',
    ),
  desafioInvalido: (): ErrorSesion =>
    errorDominio(
      'sesion.desafio_invalido',
      'Pasó demasiado tiempo o hubo muchos intentos. Vuelve a entrar con tu contraseña',
    ),
  segundoFactorActivo: (): ErrorSesion =>
    errorDominio(
      'sesion.segundo_factor_activo',
      'Tu cuenta ya tiene la verificación en dos pasos. Vuelve a entrar con tu contraseña',
    ),
};

function textoEspera(segundos: number): string {
  if (segundos < 60) return `${segundos} segundos`;
  const minutos = Math.ceil(segundos / 60);
  return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
}

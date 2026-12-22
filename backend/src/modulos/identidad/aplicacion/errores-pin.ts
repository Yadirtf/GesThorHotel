import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

export type CodigoErrorPin =
  | 'pin.incorrecto'
  | 'pin.bloqueado'
  | 'pin.dispositivo_bloqueado'
  | 'pin.sin_dispositivo'
  | 'pin.invalido'
  | 'pin.no_disponible'
  | 'pin.contrasena_invalida'
  | 'pin.espera'
  | 'pin.no_configurado';

export interface ErrorPin extends ErrorDominio<CodigoErrorPin> {
  /** Segundos que faltan para volver a intentar. */
  readonly segundos?: number;
}

/** Errores del PIN (#66). El de una persona que no existe es el mismo que el de un PIN equivocado. */
export const erroresPin = {
  incorrecto: (): ErrorPin => errorDominio('pin.incorrecto', 'El PIN no coincide'),
  bloqueado: (): ErrorPin =>
    errorDominio(
      'pin.bloqueado',
      'Fueron varios intentos. Entra con tu contraseña y tu PIN volverá a servir. Si lo olvidaste, cámbialo en Tu cuenta',
    ),
  dispositivoBloqueado: (segundos: number): ErrorPin => ({
    ...errorDominio(
      'pin.dispositivo_bloqueado',
      'Por seguridad, hoy no se puede entrar con PIN en este dispositivo. Entra con tu contraseña',
    ),
    segundos,
  }),
  sinDispositivo: (): ErrorPin =>
    errorDominio(
      'pin.sin_dispositivo',
      'Este dispositivo ya no es compartido. Entra con tu contraseña',
    ),
  noDisponible: (): ErrorPin =>
    errorDominio('pin.no_disponible', 'Tu cuenta entra con código, así que no usa PIN'),
  contrasenaInvalida: (): ErrorPin =>
    errorDominio('pin.contrasena_invalida', 'La contraseña no coincide'),
  espera: (segundos: number): ErrorPin => ({
    ...errorDominio(
      'pin.espera',
      `Por seguridad, espera ${segundos < 60 ? `${segundos} segundos` : `${Math.ceil(segundos / 60)} min`} antes de volver a intentar`,
    ),
    segundos,
  }),
  noConfigurado: (): ErrorPin =>
    errorDominio('pin.no_configurado', 'Entrar con PIN no está disponible por ahora'),
};

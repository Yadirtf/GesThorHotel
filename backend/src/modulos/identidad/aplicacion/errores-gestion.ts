import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

export type CodigoErrorGestion =
  | 'cuenta.reautenticacion_invalida'
  | 'cuenta.bloqueada'
  | 'cuenta.sin_verificacion'
  | 'cuenta.cambio_vencido'
  | 'cuenta.codigo_invalido'
  | 'cuenta.no_configurada'
  | 'cuenta.requiere_contrasena'
  | 'equipo.sin_permiso'
  | 'equipo.miembro_no_encontrado'
  | 'equipo.a_si_mismo'
  | 'equipo.cuenta_compartida'
  | 'equipo.sin_verificacion'
  | 'consola.solo_operador'
  | 'consola.hotel_inexistente'
  | 'soporte.motivo_invalido';

export interface ErrorGestion extends ErrorDominio<CodigoErrorGestion> {
  /** Solo en cuenta.bloqueada: segundos que faltan para volver a intentar. */
  readonly segundos?: number;
}

/** Errores de gestionar la verificación (#176). No dicen si falló la contraseña o el código. */
export const erroresGestion = {
  reautenticacionInvalida: (): ErrorGestion =>
    errorDominio('cuenta.reautenticacion_invalida', 'La contraseña o el código no coinciden'),
  bloqueada: (segundos: number): ErrorGestion => ({
    ...errorDominio(
      'cuenta.bloqueada',
      `Por seguridad, espera ${segundos < 60 ? `${segundos} segundos` : `${Math.ceil(segundos / 60)} minutos`} antes de volver a intentar`,
    ),
    segundos,
  }),
  sinVerificacion: (): ErrorGestion =>
    errorDominio('cuenta.sin_verificacion', 'Tu cuenta no tiene la verificación en dos pasos'),
  cambioVencido: (): ErrorGestion =>
    errorDominio(
      'cuenta.cambio_vencido',
      'Pasó demasiado tiempo o hubo muchos intentos. Confirma de nuevo que eres tú',
    ),
  codigoInvalido: (): ErrorGestion =>
    errorDominio(
      'cuenta.codigo_invalido',
      'El código no coincide. Escribe el que muestra la app de tu celular nuevo',
    ),
  noConfigurada: (): ErrorGestion =>
    errorDominio(
      'cuenta.no_configurada',
      'La verificación en dos pasos no está disponible por ahora',
    ),
  requiereContrasena: (): ErrorGestion =>
    errorDominio('cuenta.requiere_contrasena', 'Para hacer esto, escribe tu contraseña'),
  sinPermiso: (): ErrorGestion =>
    errorDominio('equipo.sin_permiso', 'Solo un dueño puede restablecer la verificación'),
  noEncontrado: (): ErrorGestion =>
    errorDominio('equipo.miembro_no_encontrado', 'No encontramos a esa persona en tu hotel'),
  aSiMismo: (): ErrorGestion =>
    errorDominio('equipo.a_si_mismo', 'Para cambiar tu celular ve a Tu cuenta'),
  cuentaCompartida: (): ErrorGestion =>
    errorDominio(
      'equipo.cuenta_compartida',
      'Esta cuenta no se puede restablecer desde aquí. Pídele que entre con un código de recuperación o escríbenos',
    ),
  objetivoSinVerificacion: (): ErrorGestion =>
    errorDominio('equipo.sin_verificacion', 'Esta persona no tiene la verificación activa'),
  soloOperador: (): ErrorGestion =>
    errorDominio('consola.solo_operador', 'Esto es solo para quien administra GesThorHotel'),
  hotelInexistente: (): ErrorGestion =>
    errorDominio('consola.hotel_inexistente', 'No encontramos ese hotel'),
  motivoInvalido: (): ErrorGestion =>
    errorDominio('soporte.motivo_invalido', 'Escribe el motivo con al menos 10 letras'),
};

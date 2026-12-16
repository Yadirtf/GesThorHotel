import type { SecretoCifrado } from './totp';

/** Quién actúa: la cuenta, la empresa y la sesión del token (nunca vienen del cuerpo de la petición). */
export interface ContextoCuenta {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly sesionId: string;
}

/** Estado de la verificación de quien tiene la sesión (#176). */
export interface EstadoSegundoFactor {
  readonly activa: boolean;
  readonly activadaEn: Date | null;
  readonly codigosRestantes: number;
  /** Su rol en esta empresa la exige: no se puede quitar. */
  readonly exigida: boolean;
}

/** Lo que hace falta para comprobar contraseña y código, con el intento ya contado en el freno. */
export interface IntentoReautenticacion {
  readonly secreto: SecretoCifrado;
  readonly ultimoPaso: number;
  readonly bloqueadoHasta: Date | null;
  readonly hashContrasena: string;
}

/**
 * Lo que la base vuelve a confirmar bajo bloqueo: la contraseña no cambió y el código vale. Uno de los dos:
 * el paso del código de la app o el código de recuperación (normalizado), que se gasta.
 */
export type PruebaReautenticacion = {
  readonly hashContrasena: string;
  readonly secreto: SecretoCifrado;
} & (
  | { readonly paso: number; readonly codigo: null }
  | { readonly paso: null; readonly codigo: string }
);

export type ResultadoRestablecer =
  | 'ok'
  | 'sin-permiso'
  | 'no-encontrado'
  | 'a-si-mismo'
  | 'compartida'
  | 'sin-verificacion'
  | 'reautenticacion';

/** Funciones de la migración 0013, siempre con el contexto del token y la conexión de sesiones. */
export interface RepositorioGestionSegundoFactor {
  estado(ctx: ContextoCuenta): Promise<EstadoSegundoFactor | null>;
  contarReautenticacion(ctx: ContextoCuenta): Promise<IntentoReautenticacion | null>;
  registrarFalloReautenticacion(ctx: ContextoCuenta): Promise<Date | null>;
  regenerarCodigos(
    ctx: ContextoCuenta,
    prueba: PruebaReautenticacion,
    codigos: readonly string[],
  ): Promise<boolean>;
  /** Cuándo vence el cambio de celular; null si la reautenticación no se confirmó. */
  iniciarCambio(
    ctx: ContextoCuenta,
    prueba: PruebaReautenticacion,
    desafio: string,
    nuevo: SecretoCifrado,
  ): Promise<Date | null>;
  contarIntentoCambio(ctx: ContextoCuenta, desafio: string): Promise<SecretoCifrado | null>;
  confirmarCambio(
    ctx: ContextoCuenta,
    desafio: string,
    nuevo: SecretoCifrado,
    paso: number,
  ): Promise<boolean>;
  restablecer(
    ctx: ContextoCuenta,
    miembroId: string,
    prueba: PruebaReautenticacion,
  ): Promise<ResultadoRestablecer>;
}

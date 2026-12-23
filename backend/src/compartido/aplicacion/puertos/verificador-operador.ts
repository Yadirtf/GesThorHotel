/** Lo que se necesita para saber si una sesión es de quien administra la plataforma (ADR-0020). */
export interface SesionDeOperador {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly sesionId: string;
}

/**
 * Dice si la sesión es de un operador de la plataforma: cuenta nombrada a mano en la base, con contraseña y código, y
 * en un equipo que no es compartido. No da acceso a ningún hotel.
 */
export interface VerificadorOperador {
  esOperador(sesion: SesionDeOperador): Promise<boolean>;
}

export const VERIFICADOR_OPERADOR = Symbol('VerificadorOperador');

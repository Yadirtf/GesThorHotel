import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Lo que identidad publica de una cuenta a su empresa: cómo se llama y con qué entra. */
export interface DatosDeCuenta {
  readonly nombre: string;
  /** Correo o usuario con que entra. */
  readonly correo: string;
}

/**
 * Directorio de las cuentas que pertenecen a la empresa del contexto (#61). Es la única puerta por la que otro
 * módulo ve datos de las cuentas: nadie fuera de identidad lee plataforma.cuentas.
 */
export interface DirectorioCuentas {
  delEquipo(contexto: ContextoEmpresa): Promise<ReadonlyMap<string, DatosDeCuenta>>;
}

export const DIRECTORIO_CUENTAS = Symbol('DirectorioCuentas');

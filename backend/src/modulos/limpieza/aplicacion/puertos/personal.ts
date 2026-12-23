import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

export interface PersonaAsignable {
  readonly miembroId: string;
  readonly nombre: string;
  /** Limpiar es su oficio; las amas de llaves también pueden, pero no se proponen. */
  readonly camarera: boolean;
}

/** Quiénes pueden recibir habitaciones hoy en la sede activa, por nombre. */
export interface PersonalDeLimpieza {
  asignables(contexto: ContextoEmpresa): Promise<readonly PersonaAsignable[]>;
}

export const PERSONAL_DE_LIMPIEZA = Symbol('PersonalDeLimpieza');

import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/**
 * Cómo se llaman hoy las personas, sedes e invitaciones de la empresa, para el registro de actividad (#67), que solo
 * guarda ids. Quien lo use no saca `cuentaId` por la API: afuera una persona del equipo es su `miembroId`.
 */
export interface DirectorioEmpresa {
  leer(
    contexto: ContextoEmpresa,
    invitaciones: readonly string[],
  ): Promise<{
    /** Todo el equipo, también quien ya no tiene acceso. */
    readonly personas: readonly {
      readonly miembroId: string;
      readonly cuentaId: string;
      readonly nombre: string;
    }[];
    /** Todas, también las desactivadas. */
    readonly sedes: ReadonlyMap<string, string>;
    readonly invitaciones: ReadonlyMap<string, string>;
  }>;
}

export const DIRECTORIO_EMPRESA = Symbol('DirectorioEmpresa');

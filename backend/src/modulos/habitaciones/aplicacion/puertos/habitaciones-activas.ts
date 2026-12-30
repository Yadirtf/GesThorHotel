import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Cuántas habitaciones activas tiene hoy la sede, para los informes (#110). También las que están fuera de servicio. */
export interface HabitacionesActivas {
  contar(contexto: ContextoEmpresa): Promise<number>;
}

export const HABITACIONES_ACTIVAS = Symbol('HabitacionesActivas');

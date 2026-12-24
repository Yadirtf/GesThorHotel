import type { Permiso } from '../../../compartido/dominio/permisos';

/** Cómo está hoy una habitación para el turno (#81, ADR-0018). No dice si está en el inventario ni si está ocupada. */
export const ESTADOS_DEL_DIA = ['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'] as const;
export type EstadoDelDia = (typeof ESTADOS_DEL_DIA)[number];

/** La que nadie ha marcado: no se afirma una limpieza que nadie hizo. */
export const ESTADO_INICIAL: EstadoDelDia = 'sucia';

export const ESTA_LIMPIA: readonly EstadoDelDia[] = ['limpia', 'inspeccionada'];

/** Se puede pasar de cualquiera a cualquiera (deshacer lo necesita): lo que limita es quién puede dejarla así. */
export const PERMISO_PARA: Readonly<Record<EstadoDelDia, Permiso>> = {
  sucia: 'estados.gestionar',
  'fuera-de-servicio': 'estados.gestionar',
  limpia: 'estados.limpiar',
  inspeccionada: 'estados.inspeccionar',
};

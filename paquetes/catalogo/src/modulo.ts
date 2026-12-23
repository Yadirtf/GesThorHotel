/** Código estable de un módulo: `kebab-case`, nunca se reutiliza (ADR-0011). */
export type CodigoModulo = string;

export const CODIGO_NUCLEO = 'nucleo';

export const CODIGO_VALIDO = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** El núcleo siempre está en el plan; los opcionales se eligen por sede. */
export type TipoModulo = 'nucleo' | 'opcional';

/** Un módulo `proximamente` se muestra «En camino» y no se puede contratar. */
export type EstadoModulo = 'disponible' | 'proximamente';

/** Lo que el software sabe hacer. Cuánto cuesta no va aquí: lo dice la oferta (ADR-0020). */
export interface Modulo {
  readonly codigo: CodigoModulo;
  readonly nombre: string;
  readonly descripcion: string;
  readonly tipo: TipoModulo;
  readonly estado: EstadoModulo;
  /** Número de la épica de GitHub que lo construye. */
  readonly epica: number;
  /** Módulos opcionales que deben estar en la misma sede. El núcleo nunca se lista: va siempre. */
  readonly dependencias: readonly CodigoModulo[];
}

import type { Resultado } from '@gesthor/dominio';

import type { Conversion, Paso, Periodo } from '../../dominio/embudo';

export type ErrorConversion = 'sin-conexion' | 'sin-sesion' | 'sin-permiso' | 'inesperado';

export interface ServicioConversion {
  /** Se envía y se olvida: si falla, nadie se entera. */
  readonly sumar: (paso: Paso) => void;
  readonly consultar: (dias: Periodo) => Promise<Resultado<Conversion, ErrorConversion>>;
}

/** Qué pasos ya se contaron en esta pestaña. */
export interface PasosContados {
  readonly tiene: (paso: Paso) => boolean;
  readonly anotar: (paso: Paso) => void;
}

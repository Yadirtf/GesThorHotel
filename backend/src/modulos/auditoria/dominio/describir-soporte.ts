import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { diferencias } from './diferencias';
import { type Carga, texto } from './leer-carga';
import type { Detalle } from './movimiento';

/** Cuando GesThorHotel entra a mirar el hotel para dar soporte (#118). */
export const DE_SOPORTE = {
  'identidad.soporte-iniciado': (c: Carga): Partial<Detalle> => ({
    cambios: diferencias(['motivoSoporte'], {}, { motivoSoporte: texto(c.motivo) }),
  }),
  'identidad.soporte-terminado': (c: Carga): Partial<Detalle> => ({
    variante: c.cierre === 'vencio' ? 'vencio' : null,
  }),
};

/** El hotel ve que entró GesThorHotel, no qué persona: aunque esa persona también sea de su equipo. */
export const esDeSoporte = (tipo: string): tipo is TipoEvento & keyof typeof DE_SOPORTE =>
  Object.hasOwn(DE_SOPORTE, tipo);

export const TIPOS_DE_SOPORTE: readonly string[] = Object.keys(DE_SOPORTE);

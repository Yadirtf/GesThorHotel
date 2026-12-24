import { type Fecha, sumarDias } from '@gesthor/dominio';
import { nocheDe, TERMINA_LA_NOCHE } from '../../../compartido/dominio/noche-de-hotel';
import type { Momento } from './cancelacion';
import type { Noches } from './noches';

/** El check-in de una reserva (#98). Solo dice quién llegó y desde cuándo ocupa la habitación. */
export interface Llegada {
  readonly llegadaId: string;
  /** null: no autorizó sus datos (ADR-0015). Puede no ser quien reservó. */
  readonly huespedId: string | null;
  readonly primeraNoche: Fecha;
  readonly registradaEn: Date;
}

/** Por qué se deshace. De una lista: escrito a mano podría traer datos de una persona. */
export const MOTIVOS_DE_DESHACER = [
  'reserva-equivocada',
  'huesped-equivocado',
  'no-se-quedo',
] as const;
export type MotivoDeDeshacer = (typeof MOTIVOS_DE_DESHACER)[number];

/** Lo que tiene recepción para corregir su propio error; después, solo quien tenga el permiso. */
export const MINUTOS_PARA_DESHACER = 60;

export function impideLlegar(
  { entrada, salida }: Noches,
  hoy: Fecha,
): 'llegada.aun_no_es_el_dia' | 'llegada.fuera_de_fechas' | null {
  if (hoy < entrada) return 'llegada.aun_no_es_el_dia';
  return hoy > salida ? 'llegada.fuera_de_fechas' : null;
}

/** La noche que empieza a usar: antes de las cinco todavía es la de ayer. `yaEstaba`: llegó el día en que entraba. */
export function primeraNocheDe(
  { entrada, salida }: Noches,
  { fecha, hora }: Momento,
  yaEstaba: boolean,
): Fecha {
  if (yaEstaba || fecha === entrada) return entrada;
  const noche = hora < TERMINA_LA_NOCHE ? sumarDias(fecha, -1) : fecha;
  const ultima = sumarDias(salida, -1);
  return noche < ultima ? noche : ultima;
}

export interface MarcaDeLimpieza {
  readonly estado: 'sucia' | 'limpia' | 'inspeccionada' | 'fuera-de-servicio';
  /** null: no se sabe. */
  readonly marcadaEn: Date | null;
}

export const estaLimpia = ({ estado }: MarcaDeLimpieza): boolean =>
  estado === 'limpia' || estado === 'inspeccionada';

/** El primer día en que, si alguien salió de ahí, esa limpieza ya no vale. null: no vale después de ninguna. */
export function dejaDeValer({ marcadaEn }: MarcaDeLimpieza): Fecha | null {
  return marcadaEn && sumarDias(nocheDe(marcadaEn), 1);
}

export const aTiempoDeDeshacer = ({ registradaEn }: Llegada, ahora: Date): boolean =>
  ahora.getTime() - registradaEn.getTime() <= MINUTOS_PARA_DESHACER * 60_000;

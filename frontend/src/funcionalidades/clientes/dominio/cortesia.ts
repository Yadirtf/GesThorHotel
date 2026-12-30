import { CATALOGO_VIGENTE, type CodigoModulo } from '@gesthor/catalogo';
import { type Fecha, fechaEn, sumarDias } from '@gesthor/dominio';

export type Origen = 'suscripcion' | 'prueba' | 'regalo';
export type OrigenCortesia = Exclude<Origen, 'suscripcion'>;

export interface ModuloDeSede {
  readonly modulo: CodigoModulo;
  readonly estado: 'activo' | 'solo-lectura';
  readonly origen: Origen;
  /** El último día que sirve, completo; null: no vence. */
  readonly ultimoDia: Fecha | null;
  /** El instante exacto, como lo dio la API: se devuelve al retirarlo. */
  readonly venceEn: string | null;
}

/** Un hotel como lo ve quien administra GesThorHotel. */
export interface Hotel {
  readonly hotelId: string;
  readonly nit: string;
  readonly razonSocial: string;
  readonly sedes: readonly {
    readonly sedeId: string;
    readonly nombre: string;
    readonly modulos: readonly ModuloDeSede[];
  }[];
}

/** Lo que se elige al dar una prueba o un regalo. */
export interface CortesiaEscrita {
  readonly sedeId: string;
  readonly modulo: CodigoModulo;
  readonly origen: OrigenCortesia;
  readonly dias: number;
  readonly motivo: string;
}

export interface Cortesia extends Omit<CortesiaEscrita, 'modulo'> {
  /** Cada envío distinto lleva la suya: reintentar el mismo no da el módulo dos veces. */
  readonly solicitudId: string;
  readonly hotelId: string;
  readonly modulos: readonly CodigoModulo[];
}

const ZONA = 'America/Bogota';
export const hoyEnColombia = (): Fecha => fechaEn(new Date(), ZONA);
export const diaDe = (instante: string): Fecha => fechaEn(new Date(instante), ZONA);
/** Vence a medianoche: el último día que sirve es el anterior. */
export const ultimoDiaAntesDe = (venceEn: string): Fecha =>
  fechaEn(new Date(Date.parse(venceEn) - 1), ZONA);
/** Hoy cuenta como el primero de los días. */
export const ultimoDiaDe = (dias: number, hoy: Fecha): Fecha => sumarDias(hoy, dias - 1);

/** Los que hoy se pueden dar: un módulo en camino todavía no funciona. */
export const modulosParaDar = () =>
  CATALOGO_VIGENTE.modulos.filter((m) => m.tipo === 'opcional' && m.estado === 'disponible');

/** Con lo que necesita para funcionar; de eso, la API salta lo que la sede ya tiene. */
export const conLoQueNecesita = (modulo: CodigoModulo): readonly CodigoModulo[] => [
  modulo,
  ...CATALOGO_VIGENTE.dependenciasDe(modulo).map((d) => d.codigo),
];

export const MAXIMO_MOTIVO = 500;

export function revisarCortesia({
  sedeId,
  modulo,
  motivo,
}: CortesiaEscrita): Readonly<Record<string, string>> {
  return {
    ...(sedeId === '' ? { sedeId: 'Falta elegir la sede' } : {}),
    ...(modulo === '' ? { modulo: 'Falta elegir el módulo' } : {}),
    ...(motivo.trim() === '' ? { motivo: 'Escribe por qué se lo das' } : {}),
  };
}

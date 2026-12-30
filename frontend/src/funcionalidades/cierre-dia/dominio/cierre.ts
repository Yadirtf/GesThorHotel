import { diasEntre, type Dinero, type Fecha, type Resultado, sumarDias } from '@gesthor/dominio';

/** Lo que falta por resolver antes de cerrar (#109, ADR-0042). */
interface EnHabitacion {
  readonly reservaId: string;
  readonly numero: number;
  /** null: no autorizó sus datos. */
  readonly huesped: string | null;
  readonly habitacion: string;
  readonly salida: Fecha;
}
export interface LlegadaSinResolver extends EnHabitacion {
  readonly entrada: Fecha;
  /** null: ya no se puede marcar que no llegó; anotar que sí, todavía. */
  readonly noLlego: { readonly penalidad: Dinero; readonly hastaCuando: Fecha } | null;
  /** Algo hace pensar que sí llegó. */
  readonly conSenales: boolean;
}
export type SalidaSinCheckOut = EnHabitacion;
export interface CajaSinCerrar {
  /** null: ya no está en el equipo. */
  readonly persona: string | null;
  readonly abiertaEn: Date;
}

/** Van juntos, con los de en medio. */
export interface Dias {
  readonly desde: Fecha;
  readonly hasta: Fecha;
}
export interface Cierre {
  /** null: esta sede nunca ha cerrado. */
  readonly ultimoCerrado: Fecha | null;
  /** null: está al día. */
  readonly porCerrar: Dias | null;
  readonly llegadas: readonly LlegadaSinResolver[];
  readonly hayMasLlegadas: boolean;
  readonly salidas: readonly SalidaSinCheckOut[];
  readonly hayMasSalidas: boolean;
  readonly cajas: readonly CajaSinCerrar[];
  readonly hayMasCajas: boolean;
}

export type ErrorCierre =
  | 'cambio'
  | 'ya-cerrado'
  | 'nada-por-cerrar'
  | 'sin-permiso'
  | 'pide-contrasena'
  | 'muy-seguido'
  | 'sin-conexion'
  | 'inesperado';
export type Respuesta = Promise<Resultado<Cierre, ErrorCierre>>;

const MAXIMO_DIAS = 366;
export const cuantosDias = ({ desde, hasta }: Dias): number => diasEntre(desde, hasta) + 1;

/** Son más de un año: después de estos quedan otros. */
export const quedanOtros = (dias: Dias, noche: Fecha): boolean =>
  cuantosDias(dias) === MAXIMO_DIAS && dias.hasta < sumarDias(noche, -1);

/** El que sigue al último cerrado, y el día en que se puede cerrar, a las 5:00 a. m. */
export const loQueSigue = (ultimo: Fecha): { readonly dia: Fecha; readonly abre: Fecha } => ({
  dia: sumarDias(ultimo, 1),
  abre: sumarDias(ultimo, 2),
});

export const nadaPendiente = ({ llegadas, salidas, cajas }: Cierre): boolean =>
  llegadas.length + salidas.length + cajas.length === 0;

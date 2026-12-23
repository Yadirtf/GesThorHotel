import type { Fallo } from './errores-importacion';

/** Una fila del Excel, con los nombres como los escribió la persona. */
export interface FilaImportada {
  readonly numero: string;
  readonly tipo: string;
  /** null: el hotel no trabaja por pisos. */
  readonly piso: string | null;
}

export const ESTADOS_IMPORTACION = ['pendiente', 'lista', 'fallida'] as const;

/** Una carga de habitaciones (#78). Pasa de pendiente a lista o a fallida, y ahí termina. */
export interface Importacion {
  readonly importacionId: string;
  readonly estado: (typeof ESTADOS_IMPORTACION)[number];
  /** Filas del archivo. */
  readonly cuantas: number;
  /** Las que se crearon; el resto ya existía. null mientras no termine bien. */
  readonly creadas: number | null;
  readonly fallos: readonly Fallo[];
  readonly creadaEn: Date;
}

/** Desde aquí ya no es normal que siga pendiente: la persona puede volver a intentarlo. */
export const DEMORADA_DESDE_MS = 2 * 60_000;
/** Después no se procesa: crear habitaciones horas más tarde, cuando ya las digitaron, sería una sorpresa. */
export const VIGENCIA_MS = 60 * 60_000;
/** Cuánto se guarda una terminada, y hasta cuándo se le recuerda a la persona cómo le fue. */
export const RETENCION_MS = 30 * 24 * 60 * 60_000;
export const RECIENTE_MS = 24 * 60 * 60_000;

/** La base ve iguales dos nombres que aquí parecían distintos («İ» e «i»). */
export const FALLO_NOMBRES: Fallo = {
  fila: null,
  campo: null,
  codigo: 'importacion.nombres_parecidos',
  valor: null,
};

export const FALLO_VENCIDA: Fallo = {
  fila: null,
  campo: null,
  codigo: 'importacion.vencida',
  valor: null,
};

const edad = ({ creadaEn }: Pick<Importacion, 'creadaEn'>, ahora: Date): number =>
  ahora.getTime() - creadaEn.getTime();

export const estaVencida = (i: Pick<Importacion, 'creadaEn'>, ahora: Date): boolean =>
  edad(i, ahora) >= VIGENCIA_MS;

export const estaDemorada = (i: Pick<Importacion, 'estado' | 'creadaEn'>, ahora: Date): boolean =>
  i.estado === 'pendiente' && edad(i, ahora) >= DEMORADA_DESDE_MS;

/** Una pendiente vencida ya no se va a procesar: se muestra fallida aunque nadie la haya marcado. */
export const comoSeVe = (i: Importacion, ahora: Date): Importacion =>
  i.estado === 'pendiente' && estaVencida(i, ahora)
    ? { ...i, estado: 'fallida', fallos: [FALLO_VENCIDA] }
    : i;

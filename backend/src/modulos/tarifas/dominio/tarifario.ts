import type { Dinero, Fecha } from '@gesthor/dominio';

/** Cómo cambia el precio según cuántas personas entran (#194). Al menos uno de los dos no es null. */
export interface PorPersonas {
  /** Si entra una sola: siempre menos que `precio`. */
  readonly una: Dinero | null;
  /** `precio` cubre a `incluidas` personas; cada una de más suma esto. Sin él, cubre a todas las que caben. */
  readonly adicional: { readonly incluidas: number; readonly precio: Dinero } | null;
}

/** Lo que vale una noche en un tipo de habitación: precio final al huésped, con impuestos, por habitación. */
export interface PrecioTipo {
  readonly tipoId: string;
  readonly precio: Dinero;
  /** null: precio fijo, sin importar cuántas personas entren. */
  readonly porPersonas: PorPersonas | null;
}

export interface DatosTemporada {
  readonly nombre: string;
  /** Primera y última noche, ambas incluidas. */
  readonly desde: Fecha;
  readonly hasta: Fecha;
  /** Cuántas noches reserva, como poco, quien entra en esta temporada (#79). null: sin mínimo. */
  readonly estanciaMinima: number | null;
}
export interface Temporada extends DatosTemporada {
  readonly temporadaId: string;
  /** Un tipo que no está aquí cobra su precio base; uno que está lo reemplaza entero, también el de por personas. */
  readonly precios: readonly PrecioTipo[];
}

/** Otra forma de cobrar la misma noche (#79), que se elige al reservar. Al menos uno de los dos ajustes no es null. */
export interface Plan {
  readonly planId: string;
  readonly nombre: string;
  /** Lo que suma cada persona, cada noche. */
  readonly suplemento: Dinero | null;
  /** Puntos de porcentaje sobre la noche, antes del suplemento. */
  readonly descuento: number | null;
  /** Quien cancela paga desde que reserva, sin el plazo gratis de la sede. */
  readonly noReembolsable: boolean;
  /** Solo para las empresas que lo tienen (#92): a los demás no se les ofrece. */
  readonly convenio: boolean;
}

/** Los precios de una sede (#71). Un tipo sin precio base no tiene precio: nunca vale 0. */
export interface Tarifario {
  readonly base: readonly PrecioTipo[];
  readonly temporadas: readonly Temporada[];
  /** Los que se pueden ofrecer: uno archivado ya no está. */
  readonly planes: readonly Plan[];
}

/** Con el plan de la empresa por la que se preguntó. null: no tiene, o no se preguntó por ninguna. */
export interface TarifarioPara extends Tarifario {
  readonly convenio: string | null;
}

/** Un precio que cambia, con el que había: lo que necesita la auditoría (#67). null: no hay precio. */
export interface CambioPrecio {
  readonly tipoId: string;
  readonly anterior: Dinero | null;
  readonly precio: Dinero | null;
  readonly porPersonasAnterior: PorPersonas | null;
  readonly porPersonas: PorPersonas | null;
}

/** El mínimo ataja el error de escribir «180» por 180.000. */
export const PRECIO_MINIMO_PESOS = 1_000n;
export const PRECIO_MAXIMO_PESOS = 100_000_000n;
/** Uno por tipo de habitación de la sede. */
export const MAXIMO_PRECIOS = 50;
export const MAXIMO_TEMPORADAS = 60;
/** De una temporada y de una estadía. */
export const MAXIMO_NOCHES = 366;
/** De la estancia mínima: una noche es no tener mínimo. */
export const MENOR_ESTANCIA_MINIMA = 2;
export const MAYOR_ESTANCIA_MINIMA = 30;
/** Los que se ofrecen a todos: más no se alcanzan a leer por teléfono. */
export const MAXIMO_PLANES = 10;
export const MAXIMO_CONVENIOS = 20;
export const MAYOR_SUPLEMENTO_PESOS = 1_000_000n;
export const MAYOR_DESCUENTO = 50;
export const PRIMERA_FECHA = '2020-01-01';
export const ULTIMA_FECHA = '2100-12-31';

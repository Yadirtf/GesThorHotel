import { type Dinero, type Fecha, sumarDias } from '@gesthor/dominio';

import type { TipoOfrecible } from './cotizacion';
import { type FechasEscritas, leerEstadia, validarFechas } from './estadia';
import type { PlanOfrecido } from './planes';
import type { Pedido, Rechazo } from './reserva';

export interface HuespedDeReserva {
  readonly huespedId: string;
  readonly nombre: string;
}

/** Lo que se va llenando. Vive solo en la memoria de la app: lleva el nombre de un huésped. */
export interface Borrador extends FechasEscritas {
  /** El mismo en cada intento de esta reserva. */
  readonly reservaId: string;
  readonly personas: number;
  readonly tipoId: string | null;
  /** null: la tarifa normal. */
  readonly plan: PlanOfrecido | null;
  readonly huesped: HuespedDeReserva | null;
  /** No autorizó el uso de sus datos: se reserva sin ellos. */
  readonly sinDatos: boolean;
  /** Por qué no quedó la vez anterior. */
  readonly rechazo: {
    readonly motivo: Rechazo;
    readonly tipo: string;
    readonly total: Dinero;
  } | null;
}

export const borradorVacio = (reservaId: string, hoy: Fecha): Borrador => ({
  reservaId,
  entrada: hoy,
  salida: sumarDias(hoy, 1),
  personas: 2,
  tipoId: null,
  plan: null,
  huesped: null,
  sinDatos: false,
  rechazo: null,
});

export type ErroresBorrador = Partial<
  Readonly<Record<'entrada' | 'salida' | 'tipo' | 'plan' | 'huesped', string>>
>;

/** Lo que falta, en el orden de la pantalla. */
export function validarBorrador(
  borrador: Borrador,
  contexto: {
    readonly hoy: Fecha;
    readonly habitacion: TipoOfrecible | null;
    /** El que eligió ya no se ofrece. */
    readonly sinPlan: boolean;
    /** Qué hacer si no hay habitación elegida: depende de si hay de dónde elegir. */
    readonly faltaTipo: string;
    /** Está llenando la ficha de un huésped nuevo. */
    readonly registrando: boolean;
  },
): ErroresBorrador {
  const fechas = validarFechas(borrador, contexto.hoy);
  const conHuesped = borrador.huesped !== null || borrador.sinDatos;
  return {
    ...fechas,
    ...(contexto.habitacion || Object.keys(fechas).length > 0 ? {} : { tipo: contexto.faltaTipo }),
    ...(contexto.sinPlan ? { plan: 'Elige un plan o la tarifa normal.' } : {}),
    ...(conHuesped
      ? {}
      : {
          huesped: contexto.registrando
            ? 'Guarda al huésped antes de crear la reserva.'
            : 'Busca al huésped o elige reservar sin sus datos.',
        }),
  };
}

/** Lo que se le manda a la API; null si aún falta algo. */
export function pedidoDe(
  borrador: Borrador,
  elegido: TipoOfrecible | null,
  hoy: Fecha,
): Pedido | null {
  const estadia = leerEstadia(borrador, hoy);
  if (!estadia || !elegido || (!borrador.huesped && !borrador.sinDatos)) return null;
  return {
    ...estadia,
    reservaId: borrador.reservaId,
    tipoId: elegido.tipoId,
    personas: borrador.personas,
    huespedId: borrador.huesped?.huespedId ?? null,
    planId: borrador.plan?.planId ?? null,
    totalVisto: elegido.total,
  };
}

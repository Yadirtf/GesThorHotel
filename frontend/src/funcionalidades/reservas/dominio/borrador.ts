import { type Dinero, type Fecha, sumarDias } from '@gesthor/dominio';

import type { TipoOfrecible } from './cotizacion';
import { type FechasEscritas, leerEstadia, validarFechas } from './estadia';
import type { PlanOfrecido } from './planes';
import type { Pedido, Rechazo } from './reserva';

export interface HuespedDeReserva {
  readonly huespedId: string;
  readonly nombre: string;
}

/** La que se tocó en el calendario (#85). */
export interface HabitacionElegida {
  readonly habitacionId: string;
  readonly numero: string;
}

/** Por cuál viene (#92). */
export interface CompaniaDeReserva {
  readonly companiaId: string;
  readonly nit: string;
  readonly razonSocial: string;
}

/** Con qué plan se cobra. */
export interface ConPlan {
  /** null: la tarifa normal. */
  readonly plan: PlanOfrecido | null;
  /** Alguien tocó el plan: ya no se pone solo el de convenio (#92). */
  readonly planElegido: boolean;
}

/** Lo que se va llenando. Vive solo en la memoria de la app: lleva el nombre de un huésped. */
export interface Borrador extends FechasEscritas, ConPlan {
  /** El mismo en cada intento de esta reserva. */
  readonly reservaId: string;
  readonly personas: number;
  readonly tipoId: string | null;
  /** null: la primera libre del tipo. */
  readonly habitacion: HabitacionElegida | null;
  /** null: no viene por una empresa. */
  readonly compania: CompaniaDeReserva | null;
  readonly huesped: HuespedDeReserva | null;
  /** No autorizó el uso de sus datos: se reserva sin ellos. */
  readonly sinDatos: boolean;
  /** Por qué no quedó la vez anterior. */
  readonly rechazo: {
    readonly motivo: Rechazo;
    /** Por cuál venía. */
    readonly compania: string | null;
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
  habitacion: null,
  plan: null,
  planElegido: false,
  compania: null,
  huesped: null,
  sinDatos: false,
  rechazo: null,
});

/** Lo elegido con una empresa no vale para la siguiente: ni su convenio, ni haberlo cambiado por la tarifa normal. */
export const conEmpresa = <T extends ConPlan>(
  borrador: T,
  compania: CompaniaDeReserva | null,
): T & { readonly compania: CompaniaDeReserva | null } => ({
  ...borrador,
  compania,
  ...(borrador.plan === null || borrador.plan.convenio ? { plan: null, planElegido: false } : {}),
});

/** Si nadie ha tocado el plan, se cobra con el convenio de la empresa por la que viene. */
export const conConvenio = <T extends ConPlan>(
  borrador: T,
  ofrecidos: readonly PlanOfrecido[],
): T =>
  borrador.planElegido
    ? borrador
    : { ...borrador, plan: ofrecidos.find(({ convenio }) => convenio) ?? null };

export type ErroresBorrador = Partial<
  Readonly<
    Record<'entrada' | 'salida' | 'tipo' | 'compania' | 'plan' | 'huesped' | 'permiso', string>
  >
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
    /** Dejó abierta la lista de empresas. */
    readonly eligiendoEmpresa: boolean;
    /** El huésped no ha autorizado guardar su empresa. */
    readonly faltaPermiso: boolean;
  },
): ErroresBorrador {
  const fechas = validarFechas(borrador, contexto.hoy);
  const conHuesped = borrador.huesped !== null || borrador.sinDatos;
  return {
    ...fechas,
    ...(contexto.habitacion || Object.keys(fechas).length > 0 ? {} : { tipo: contexto.faltaTipo }),
    ...(contexto.eligiendoEmpresa ? { compania: 'Elige la empresa o toca Cancelar.' } : {}),
    ...(contexto.sinPlan ? { plan: 'Elige un plan o la tarifa normal.' } : {}),
    ...(conHuesped
      ? contexto.faltaPermiso
        ? { permiso: 'Guarda su permiso o sigue sin empresa.' }
        : {}
      : {
          huesped: contexto.registrando
            ? 'Guarda al huésped antes de crear la reserva.'
            : 'Busca al huésped o elige reservar sin sus datos.',
        }),
  };
}

/** Solo si sigue siendo del tipo que se va a reservar. */
export const habitacionDe = (
  { habitacion, tipoId }: Borrador,
  elegido: Pick<TipoOfrecible, 'tipoId'> | null,
): HabitacionElegida | null => (elegido?.tipoId === tipoId ? habitacion : null);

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
    habitacionId: habitacionDe(borrador, elegido)?.habitacionId ?? null,
    personas: borrador.personas,
    huespedId: borrador.huesped?.huespedId ?? null,
    planId: borrador.plan?.planId ?? null,
    companiaId: borrador.compania?.companiaId ?? null,
    totalVisto: elegido.total,
  };
}

import {
  type CodigoModulo,
  type Cotizacion,
  cotizarPlan,
  MAXIMO_HABITACIONES,
  MAXIMO_SEDES,
  type Oferta,
  type PlanOferta,
} from '@gesthor/catalogo';

import { ajustar, restar, sumar } from './eleccion';

/** Una sede como se va escribiendo: las habitaciones siguen siendo texto hasta que se cotizan. */
export interface SedeEscrita {
  /** Solo para reconocerla en la pantalla; no sale de ella. */
  readonly clave: number;
  /** De qué sede del hotel es. null: falta elegirla, o quien arma el plan no va a pagarlo. */
  readonly sedeId: string | null;
  readonly habitaciones: string;
  /** Lo que se suma a lo que el plan ya trae. */
  readonly modulos: readonly CodigoModulo[];
}
export type PlanEscrito = readonly SedeEscrita[];

const SEDE_VACIA: SedeEscrita = { clave: 0, sedeId: null, habitaciones: '', modulos: [] };
export const PLAN_VACIO: PlanEscrito = [SEDE_VACIA];

/** null si no es un número entero que el catálogo admita. */
export function leerHabitaciones(texto: string): number | null {
  if (!/^\d{1,4}$/.test(texto)) return null;
  const habitaciones = Number(texto);
  return habitaciones >= 1 && habitaciones <= MAXIMO_HABITACIONES ? habitaciones : null;
}

/** El precio del plan, o en qué sedes (desde 1) falta decir las habitaciones. Nunca un total a medias. */
export function cotizarEscrito(
  oferta: Oferta,
  elegido: PlanOferta,
  plan: PlanEscrito,
): Cotizacion | { readonly faltan: readonly number[] } {
  const faltan = plan.flatMap((s, i) => (leerHabitaciones(s.habitaciones) === null ? [i + 1] : []));
  if (faltan.length > 0) return { faltan };
  const cotizacion = cotizarPlan(oferta, {
    planId: elegido.planId,
    sedes: plan.map(({ habitaciones, modulos }) => ({
      habitaciones: Number(habitaciones),
      modulos,
    })),
  });
  // El plan solo se arma con lo que la oferta permite: si lo rechaza, es un defecto de esta pantalla.
  if (!cotizacion.ok) throw new Error(cotizacion.error.mensaje);
  return cotizacion.valor;
}

/** Lo que se le pide pagar al servidor: sin precios, porque los calcula él. */
export interface PedidoPlan {
  readonly oferta: number;
  readonly planId: string;
  readonly sedes: readonly {
    readonly sedeId: string;
    readonly habitaciones: number;
    readonly modulos: readonly CodigoModulo[];
  }[];
}

export const escribirHabitaciones = (
  plan: PlanEscrito,
  clave: number,
  habitaciones: string,
): PlanEscrito => plan.map((s) => (s.clave === clave ? { ...s, habitaciones } : s));

export const cabeOtraSede = (plan: PlanEscrito): boolean => plan.length < MAXIMO_SEDES;

/** La nueva trae los módulos que ya tienen todas las demás: es lo que la persona viene pidiendo. */
export function agregarSede(plan: PlanEscrito): PlanEscrito {
  if (!cabeOtraSede(plan)) return plan;
  const clave = Math.max(...plan.map((s) => s.clave)) + 1;
  const comunes = (plan[0]?.modulos ?? []).filter((m) => plan.every((s) => s.modulos.includes(m)));
  return [...plan, { ...SEDE_VACIA, clave, modulos: comunes }];
}

export const quitarSede = (plan: PlanEscrito, clave: number): PlanEscrito =>
  plan.length > 1 ? plan.filter((s) => s.clave !== clave) : plan;

/** Pone o quita un módulo, con lo que necesita o lo que depende de él. Sin `clave`, en todas las sedes. */
export const cambiarModulo = (
  oferta: Oferta,
  elegido: PlanOferta,
  plan: PlanEscrito,
  { codigo, puesto, clave }: { codigo: CodigoModulo; puesto: boolean; clave?: number },
): PlanEscrito =>
  plan.map((s) =>
    clave === undefined || s.clave === clave
      ? {
          ...s,
          modulos: puesto
            ? sumar(oferta, elegido, s.modulos, codigo)
            : restar(oferta.catalogo, s.modulos, codigo),
        }
      : s,
  );

/** Al cambiar de plan se conserva lo que todavía tiene sentido sumar. */
export const ajustarAlPlan = (
  oferta: Oferta,
  elegido: PlanOferta,
  plan: PlanEscrito,
): PlanEscrito => plan.map((s) => ({ ...s, modulos: ajustar(oferta, elegido, s.modulos) }));

/** Solo para un plan que ya se pudo cotizar: sus habitaciones son números válidos. null si a una fila le falta su sede. */
export function pedidoDe(oferta: number, planId: string, plan: PlanEscrito): PedidoPlan | null {
  const sedes = plan.flatMap(({ sedeId, habitaciones, modulos }) =>
    sedeId === null ? [] : [{ sedeId, habitaciones: Number(habitaciones), modulos }],
  );
  return sedes.length === plan.length ? { oferta, planId, sedes } : null;
}

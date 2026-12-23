import {
  agregarModulo,
  type Catalogo,
  type CodigoModulo,
  type Cotizacion,
  cotizarPlan,
  MAXIMO_HABITACIONES,
  MAXIMO_SEDES,
  quitarModulo,
} from '@gesthor/catalogo';

/** Una sede como se va escribiendo: las habitaciones siguen siendo texto hasta que se cotizan. */
export interface SedeEscrita {
  /** Solo para reconocerla en la pantalla; no sale de ella. */
  readonly clave: number;
  readonly habitaciones: string;
  readonly modulos: readonly CodigoModulo[];
}
export type PlanEscrito = readonly SedeEscrita[];

const SEDE_VACIA: SedeEscrita = { clave: 0, habitaciones: '', modulos: [] };
export const PLAN_VACIO: PlanEscrito = [SEDE_VACIA];

/** null si no es un número entero que el catálogo admita. */
export function leerHabitaciones(texto: string): number | null {
  if (!/^\d{1,4}$/.test(texto)) return null;
  const habitaciones = Number(texto);
  return habitaciones >= 1 && habitaciones <= MAXIMO_HABITACIONES ? habitaciones : null;
}

/** El precio del plan, o en qué sedes (desde 1) falta decir las habitaciones. Nunca un total a medias. */
export function cotizarEscrito(
  catalogo: Catalogo,
  plan: PlanEscrito,
): Cotizacion | { readonly faltan: readonly number[] } {
  const faltan = plan.flatMap((s, i) => (leerHabitaciones(s.habitaciones) === null ? [i + 1] : []));
  if (faltan.length > 0) return { faltan };
  const cotizacion = cotizarPlan(catalogo, {
    sedes: plan.map(({ habitaciones, modulos }) => ({
      habitaciones: Number(habitaciones),
      modulos,
    })),
  });
  // El plan solo se arma con lo que el catálogo ofrece: si lo rechaza, es un defecto de esta pantalla.
  if (!cotizacion.ok) throw new Error(cotizacion.error.mensaje);
  return cotizacion.valor;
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
  catalogo: Catalogo,
  plan: PlanEscrito,
  { codigo, puesto, clave }: { codigo: CodigoModulo; puesto: boolean; clave?: number },
): PlanEscrito => {
  const cambiar = puesto ? agregarModulo : quitarModulo;
  return plan.map((s) =>
    clave === undefined || s.clave === clave
      ? { ...s, modulos: cambiar(catalogo, s.modulos, codigo) }
      : s,
  );
};

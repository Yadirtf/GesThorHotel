import { type Dinero, type Fecha, sumarDias } from '@gesthor/dominio';

import type { HuespedDeReserva } from './borrador';
import { type FechasEscritas, leerEstadia, validarFechas } from './estadia';
import { MAXIMO_POR_ENVIO, type PedidoGrupo } from './grupo';
import { cuantasElegidas, type Elecciones, type Linea, noAlcanza } from './lineas-grupo';
import type { PlanOfrecido } from './planes';

/** Lo que se va llenando para reservar varias. Vive solo en la memoria de la app: lleva el nombre de un huésped. */
export interface BorradorGrupo extends FechasEscritas {
  readonly grupoId: string;
  /** Uno por habitación, los mismos en cada intento: repetirlo no vende dos veces. */
  readonly ids: readonly string[];
  readonly elecciones: Elecciones;
  readonly plan: PlanOfrecido | null;
  readonly huesped: HuespedDeReserva | null;
  readonly sinDatos: boolean;
  /** Lo que se mandó sin tener respuesta: pudo quedar. Hasta saberlo solo se repite igual, no se cambia. */
  readonly enDuda: PedidoGrupo | null;
}

export const borradorGrupo = (
  nuevoId: () => string,
  hoy: Fecha,
  fechas: FechasEscritas = { entrada: hoy, salida: sumarDias(hoy, 1) },
  elecciones: Elecciones = {},
): BorradorGrupo => ({
  grupoId: nuevoId(),
  ids: Array.from({ length: MAXIMO_POR_ENVIO }, nuevoId),
  entrada: fechas.entrada,
  salida: fechas.salida,
  elecciones,
  plan: null,
  huesped: null,
  sinDatos: false,
  enDuda: null,
});

export type ErroresGrupo = Partial<
  Readonly<Record<'entrada' | 'salida' | 'habitaciones' | 'plan' | 'huesped', string>>
>;

export interface ContextoGrupo {
  readonly hoy: Fecha;
  readonly lineas: readonly Linea[];
  /** Eligió de un tipo que ya no se ofrece. */
  readonly hayPerdidas: boolean;
  readonly sinPlan: boolean;
  readonly registrando: boolean;
  /** El grupo ya existe: basta una, y ya tiene quien responda. */
  readonly agregando: boolean;
}

function faltaEnHabitaciones(
  { elecciones }: BorradorGrupo,
  { lineas, hayPerdidas, agregando }: ContextoGrupo,
): string | null {
  const elegidas = cuantasElegidas(elecciones);
  if (hayPerdidas || lineas.some(noAlcanza)) return 'Ajusta las que ya no alcanzan.';
  if (agregando) return elegidas === 0 ? 'Elige al menos una habitación.' : null;
  return elegidas < 2 ? 'Elige al menos dos habitaciones. Para una sola, usa Nueva reserva.' : null;
}

/** Lo que falta, en el orden de la pantalla. */
export function validarGrupo(borrador: BorradorGrupo, contexto: ContextoGrupo): ErroresGrupo {
  const fechas = validarFechas(borrador, contexto.hoy);
  const habitaciones =
    Object.keys(fechas).length > 0 ? null : faltaEnHabitaciones(borrador, contexto);
  const conResponsable = contexto.agregando || borrador.huesped !== null || borrador.sinDatos;
  return {
    ...fechas,
    ...(habitaciones ? { habitaciones } : {}),
    ...(contexto.sinPlan ? { plan: 'Elige un plan o la tarifa normal.' } : {}),
    ...(conResponsable
      ? {}
      : {
          huesped: contexto.registrando
            ? 'Guarda al huésped antes de reservar el grupo.'
            : 'Busca a quien responde por el grupo o sigue sin sus datos.',
        }),
  };
}

/** Lo que se le manda a la API; null si aún falta algo. */
export function pedidoGrupo(
  borrador: BorradorGrupo,
  contexto: ContextoGrupo & { readonly total: Dinero | null },
): PedidoGrupo | null {
  const estadia = leerEstadia(borrador, contexto.hoy);
  if (!estadia || !contexto.total) return null;
  if (Object.keys(validarGrupo(borrador, contexto)).length > 0) return null;
  const cada = contexto.lineas.flatMap(({ tipoId, personas, cuantas }) =>
    Array.from({ length: cuantas }, () => ({ tipoId, personas })),
  );
  return {
    ...estadia,
    grupoId: borrador.grupoId,
    responsableId: borrador.huesped?.huespedId ?? null,
    planId: borrador.plan?.planId ?? null,
    totalVisto: contexto.total,
    habitaciones: cada.flatMap((h, i) => {
      const reservaId = borrador.ids[i];
      return reservaId ? [{ reservaId, ...h }] : [];
    }),
  };
}

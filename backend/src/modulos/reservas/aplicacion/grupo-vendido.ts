import {
  type Grupo,
  type HabitacionPedida,
  mismoResponsable,
  type Responsable,
} from '../dominio/grupo';
import type { Noches } from '../dominio/noches';
import { mismaReserva, type Reserva, SIN_HUESPED_NI_EMPRESA } from '../dominio/reserva';
import { sumar, type Venta } from './precio-de-venta';
import type { GrupoPorVender } from './puertos/grupos';

/** Lo que se le vende a un grupo, con las noches ya leídas. */
export interface PedidoLeido extends Noches {
  readonly grupoId: string;
  readonly planId: string | null;
  readonly habitaciones: readonly HabitacionPedida[];
  readonly bloqueoId?: string | undefined;
  /** undefined: se agregan a uno que ya existe, con quien responde por él. */
  readonly responsable: Responsable | undefined;
}

export const grupoCreado = (
  { grupoId, numero, responsableId, companiaId }: Grupo,
  { habitaciones, entrada, salida }: PedidoLeido,
  precios: Venta['precios'],
  ocurridoEn: Date,
) => ({
  tipo: 'reservas.grupo-creado' as const,
  ocurridoEn,
  carga: {
    ...{ grupoId, numero, responsableId, companiaId, entrada, salida },
    ...{ habitaciones: habitaciones.length, total: sumar(precios) },
  },
});

/** El mismo envío otra vez: las mismas habitaciones, en el mismo grupo y con el mismo total. */
export function esReintento(
  { habitaciones, responsable, planId, entrada, salida }: PedidoLeido,
  totalVisto: string,
  grupo: GrupoPorVender | null,
  previas: readonly Reserva[],
): boolean {
  if (grupo === null || previas.length !== habitaciones.length) return false;
  if (responsable !== undefined && !mismoResponsable(responsable, grupo)) return false;
  return (
    sumar(previas).aTexto() === totalVisto &&
    habitaciones.every(({ reservaId, tipoId, personas }) => {
      const previa = previas.find((r) => r.reservaId === reservaId);
      const pedida = { tipoId, personas, planId, entrada, salida, ...SIN_HUESPED_NI_EMPRESA };
      return (
        previa?.grupo?.grupoId === grupo.grupoId &&
        mismaReserva(previa, pedida, previa.total.aTexto())
      );
    })
  );
}

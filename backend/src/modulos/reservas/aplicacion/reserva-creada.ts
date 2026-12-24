import { Dinero } from '@gesthor/dominio';
import { numeroDe, type ReservaNueva, type ReservasCreadas } from './puertos/reservas';

/** El hecho de una reserva vendida, suelta o de un grupo. */
export function reservaCreada(
  { reservaId, noches, tipoId, personas, habitacionId, huespedId, planId, ...n }: ReservaNueva,
  { numeros, politica }: ReservasCreadas,
  ocurridoEn: Date,
  deDonde: { readonly grupoId?: string; readonly bloqueoId?: string } = {},
) {
  const total = noches.reduce((t, { precio }) => t.sumar(precio), Dinero.cero());
  return {
    tipo: 'reservas.reserva-creada' as const,
    ocurridoEn,
    carga: {
      ...{ reservaId, numero: numeroDe(numeros, reservaId), ...deDonde, tipoId, personas },
      ...{ huespedId, planId, entrada: n.entrada, salida: n.salida, habitacionId, politica, total },
    },
  };
}

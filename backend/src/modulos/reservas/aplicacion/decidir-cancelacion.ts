import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import type { EventoDominio } from '../../../compartido/dominio/evento-dominio';
import {
  type Cancelacion,
  type Momento,
  type Motivo,
  motivosPosibles,
  penalidadDe,
  plazoGratis,
} from '../dominio/cancelacion';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { momento } from './momento';
import type { ReservaConCondiciones } from './puertos/reservas';

/** Lo mismo al cancelar una (#95) que al marcar varias en el cierre del día (#109). */
export function eventoDeCancelacion(
  leida: ReservaConCondiciones,
  { motivo, penalidad }: Cancelacion,
  instante: Date,
  /** Solo al cerrar el día: si algo hacía pensar que sí llegó. */
  senales: { readonly conSenales?: boolean } = {},
): EventoDominio {
  const { reserva, condiciones, politica } = leida;
  return {
    tipo: motivo === 'no-show' ? 'reservas.no-show-marcado' : 'reservas.reserva-cancelada',
    ocurridoEn: instante,
    carga: {
      ...{ reservaId: reserva.reservaId, numero: reserva.numero, motivo, penalidad, politica },
      ...{ entrada: reserva.entrada, salida: reserva.salida, total: reserva.total },
      plazoGratis: plazoGratis(reserva, condiciones),
      penalidadPerdonada: perdonada(leida, motivo, momento(instante)),
      huespedId: reserva.huespedId,
      ...senales,
    },
  };
}

/** Lo que habría costado si no fuera por el hotel: el dueño ve qué se dejó de cobrar. */
function perdonada(
  { reserva, condiciones }: ReservaConCondiciones,
  motivo: Motivo,
  ahora: Momento,
): Dinero | null {
  const costaba = penalidadDe('huesped', reserva, condiciones, ahora);
  return motivo === 'hotel' && !costaba.esCero() ? costaba : null;
}

/** Con el turno de reservas tomado: el plazo se mira en el instante en que se cancela. */
export function decidir(
  { reserva, condiciones }: ReservaConCondiciones,
  motivo: Motivo,
  penalidadVista: string,
  ahora: Momento,
): Resultado<Cancelacion, ErrorReserva> {
  if (reserva.llegada) return fallo(errorReserva('reserva.ya_llego'));
  if (!motivosPosibles(reserva, ahora.fecha).includes(motivo)) {
    return fallo(errorReserva('reserva.no_se_puede_cancelar'));
  }
  const penalidad = penalidadDe(motivo, reserva, condiciones, ahora);
  return penalidad.aTexto() === penalidadVista
    ? exito({ motivo, penalidad })
    : fallo(errorReserva('reserva.penalidad_cambio'));
}

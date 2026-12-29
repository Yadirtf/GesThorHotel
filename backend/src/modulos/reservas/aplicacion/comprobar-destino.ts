import { exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import { empiezaAUsarla, type Lugar } from '../dominio/cambio-estadia';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Destino, LecturaDeCambio, ReservaParaCambiar } from './puertos/cambio-de-estadia';

/** La habitación a la que pasa, si ahí caben y está libre esas noches; si no, por qué no. */
export async function comprobarDestino(
  lectura: LecturaDeCambio,
  { reserva: { reservaId, personas }, lugar: antes, habitacionDesde }: ReservaParaCambiar,
  despues: Lugar,
  hoy: Fecha,
): Promise<Resultado<Destino, ErrorReserva>> {
  const destino = await lectura.destino(despues.habitacionId);
  if (!destino) return fallo(errorReserva('reserva.habitacion_no_disponible'));
  // En la suya ya cupieron, aunque después se haya corregido cuántos caben.
  if (antes.habitacionId !== despues.habitacionId && personas > destino.capacidad) {
    return fallo(errorReserva('reserva.no_caben_en_habitacion'));
  }
  // Antes de que pasara a la suya, ahí pudo dormir otra persona.
  const entrada = antes.habitacionId === despues.habitacionId ? habitacionDesde : null;
  const suyas = { ...despues, entrada: entrada ?? despues.entrada };
  if (await lectura.ocupadaPorOtra(reservaId, suyas, hoy)) {
    return fallo(errorReserva('reserva.habitacion_ocupada'));
  }
  return destino.fueraDeServicio && empiezaAUsarla(antes, despues, hoy)
    ? fallo(errorReserva('reserva.habitacion_fuera_de_servicio'))
    : exito(destino);
}

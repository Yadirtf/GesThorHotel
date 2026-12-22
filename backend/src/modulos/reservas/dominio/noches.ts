import {
  diasEntre,
  exito,
  fallo,
  type Fecha,
  leerFecha,
  type Resultado,
  sumarDias,
} from '@gesthor/dominio';
import {
  type ErrorDisponibilidad,
  errorDisponibilidad,
  MAXIMO_DIAS_DE_ANTICIPACION,
  MAXIMO_NOCHES,
} from './errores-disponibilidad';

/** Las noches de una estadía: la de `entrada` se duerme en el hotel, la de `salida` ya no. */
export interface Noches {
  readonly entrada: Fecha;
  readonly salida: Fecha;
}

/** `hoy` es el día del calendario en el hotel; la fecha hotelera llega con el cierre del día (#109). */
export function leerNoches(
  pedidas: { readonly entrada: string; readonly salida: string },
  hoy: Fecha,
): Resultado<Noches, ErrorDisponibilidad> {
  const entrada = leerFecha(pedidas.entrada);
  const salida = leerFecha(pedidas.salida);
  if (!entrada || !salida) return fallo(errorDisponibilidad('disponibilidad.fechas_invalidas'));
  const noches = diasEntre(entrada, salida);
  if (noches < 1 || noches > MAXIMO_NOCHES) {
    return fallo(errorDisponibilidad('disponibilidad.fechas_invalidas'));
  }
  // Desde ayer: quien llega pasada la medianoche ocupa la noche anterior.
  if (entrada < sumarDias(hoy, -1)) {
    return fallo(errorDisponibilidad('disponibilidad.entrada_pasada'));
  }
  if (diasEntre(hoy, entrada) > MAXIMO_DIAS_DE_ANTICIPACION) {
    return fallo(errorDisponibilidad('disponibilidad.muy_lejana'));
  }
  return exito({ entrada, salida });
}

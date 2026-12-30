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

interface NochesEscritas {
  readonly entrada: string;
  readonly salida: string;
}

/** Bien escritas y en orden, sean de cuando sean. */
export function nochesEscritas(pedidas: NochesEscritas): Resultado<Noches, ErrorDisponibilidad> {
  const entrada = leerFecha(pedidas.entrada);
  const salida = leerFecha(pedidas.salida);
  if (!entrada || !salida) return fallo(errorDisponibilidad('disponibilidad.fechas_invalidas'));
  const noches = diasEntre(entrada, salida);
  if (noches < 1 || noches > MAXIMO_NOCHES) {
    return fallo(errorDisponibilidad('disponibilidad.fechas_invalidas'));
  }
  return exito({ entrada, salida });
}

/**
 * Si a esas noches todavía se les puede vender. `hoy` es el día del calendario en el hotel, no la fecha
 * hotelera: vender no espera a que alguien cierre el día (ADR-0042).
 */
export function vendiblesDesde(noches: Noches, hoy: Fecha): Resultado<Noches, ErrorDisponibilidad> {
  const { entrada } = noches;
  // Desde ayer: quien llega pasada la medianoche ocupa la noche anterior.
  if (entrada < sumarDias(hoy, -1)) {
    return fallo(errorDisponibilidad('disponibilidad.entrada_pasada'));
  }
  if (diasEntre(hoy, entrada) > MAXIMO_DIAS_DE_ANTICIPACION) {
    return fallo(errorDisponibilidad('disponibilidad.muy_lejana'));
  }
  return exito(noches);
}

export function leerNoches(
  pedidas: NochesEscritas,
  hoy: Fecha,
): Resultado<Noches, ErrorDisponibilidad> {
  const noches = nochesEscritas(pedidas);
  return noches.ok ? vendiblesDesde(noches.valor, hoy) : noches;
}

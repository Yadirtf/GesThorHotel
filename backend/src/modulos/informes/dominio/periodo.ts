import {
  diasEntre,
  exito,
  fallo,
  type Fecha,
  leerFecha,
  type Resultado,
  sumarDias,
} from '@gesthor/dominio';
import { type ErrorInforme, errorInforme } from './errores-informe';

/** Los días de un informe, los dos incluidos. */
export interface Periodo {
  readonly desde: Fecha;
  readonly hasta: Fecha;
}

/** Un año, también si es bisiesto. */
export const MAXIMO_DIAS = 366;
/** Los mismos límites que guarda la base. */
const [PRIMERO, ULTIMO] = ['2020-01-01', '2100-12-31'];

export function leerPeriodo(desde: string, hasta: string): Resultado<Periodo, ErrorInforme> {
  const [primero, ultimo] = [leerFecha(desde), leerFecha(hasta)];
  if (!primero || !ultimo || primero > ultimo || primero < PRIMERO || ultimo > ULTIMO) {
    return fallo(errorInforme('informes.fechas_invalidas'));
  }
  return diasEntre(primero, ultimo) < MAXIMO_DIAS
    ? exito({ desde: primero, hasta: ultimo })
    : fallo(errorInforme('informes.periodo_largo'));
}

export const diasDe = ({ desde, hasta }: Periodo): readonly Fecha[] =>
  Array.from({ length: diasEntre(desde, hasta) + 1 }, (_, i) => sumarDias(desde, i));

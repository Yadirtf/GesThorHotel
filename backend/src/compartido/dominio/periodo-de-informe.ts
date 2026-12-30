import {
  diasEntre,
  type ErrorDominio,
  errorDominio,
  exito,
  fallo,
  type Fecha,
  leerFecha,
  type Resultado,
  sumarDias,
} from '@gesthor/dominio';
import { empiezaElDia } from './noche-de-hotel';

const FECHAS_INVALIDAS = 'Elige dos fechas válidas, la primera antes que la última';
/** Lo más largo que se consulta de una vez, los dos días incluidos. El año puede ser bisiesto. */
const MAXIMOS = {
  anio: { dias: 366, mensaje: 'Elige un año como máximo' },
  mes: { dias: 31, mensaje: 'Elige 31 días como máximo' },
} as const;
export type MaximoDeInforme = keyof typeof MAXIMOS;

export type ErrorInforme = ErrorDominio<'informes.fechas_invalidas' | 'informes.periodo_largo'>;

/** Los días de un informe, los dos incluidos (#110). */
export interface Periodo {
  readonly desde: Fecha;
  readonly hasta: Fecha;
}
export interface FechasPedidas {
  readonly desde: string;
  readonly hasta: string;
}

/** Los mismos límites que guarda la base. */
const [PRIMERO, ULTIMO] = ['2020-01-01', '2100-12-31'];

export function leerPeriodo(
  { desde, hasta }: FechasPedidas,
  maximo: MaximoDeInforme,
): Resultado<Periodo, ErrorInforme> {
  const [primero, ultimo] = [leerFecha(desde), leerFecha(hasta)];
  if (!primero || !ultimo || primero > ultimo || primero < PRIMERO || ultimo > ULTIMO) {
    return fallo(errorDominio('informes.fechas_invalidas', FECHAS_INVALIDAS));
  }
  const { dias, mensaje } = MAXIMOS[maximo];
  return diasEntre(primero, ultimo) < dias
    ? exito({ desde: primero, hasta: ultimo })
    : fallo(errorDominio('informes.periodo_largo', mensaje));
}

export const diasDe = ({ desde, hasta }: Periodo): readonly Fecha[] =>
  Array.from({ length: diasEntre(desde, hasta) + 1 }, (_, i) => sumarDias(desde, i));

/** Desde `inicio` y antes de `fin`. */
export interface Tramo {
  readonly inicio: Date;
  readonly fin: Date;
}
/** Lo de la madrugada es del día anterior, como en el cierre del día (ADR-0042). */
export const tramoDe = ({ desde, hasta }: Periodo): Tramo => ({
  inicio: empiezaElDia(desde),
  fin: empiezaElDia(sumarDias(hasta, 1)),
});

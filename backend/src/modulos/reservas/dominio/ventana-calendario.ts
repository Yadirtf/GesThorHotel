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
import { MAXIMO_DIAS_DE_ANTICIPACION } from './errores-disponibilidad';

/** Un mes: lo más que cabe en una pantalla sin leer la historia de la sede. */
export const MAXIMO_NOCHES_CALENDARIO = 31;
const DIAS_ATRAS = 31;
const DIAS_CON_PIN = 14;

/** Los días que se ven, con quien sale el primero: `hasta` ya no está. */
export interface Ventana {
  readonly desde: Fecha;
  readonly hasta: Fecha;
}

export interface VentanaPedida {
  /** null: desde hoy. */
  readonly desde: string | null;
  readonly noches: number;
}

export type ErrorCalendario = ErrorDominio<'calendario.rango_invalido'>;

export function leerVentana(
  { desde: pedido, noches }: VentanaPedida,
  hoy: Fecha,
): Resultado<Ventana, ErrorCalendario> {
  const desde = pedido === null ? hoy : leerFecha(pedido);
  const dentro =
    desde !== null &&
    noches >= 1 &&
    noches <= MAXIMO_NOCHES_CALENDARIO &&
    diasEntre(hoy, desde) >= -DIAS_ATRAS &&
    diasEntre(hoy, desde) <= MAXIMO_DIAS_DE_ANTICIPACION;
  return dentro
    ? exito({ desde, hasta: sumarDias(desde, noches) })
    : fallo(
        errorDominio(
          'calendario.rango_invalido',
          'Elige una fecha desde hace un mes hasta dentro de dos años',
        ),
      );
}

/** Lo que el turno necesita: con PIN no se recorre quién se hospedó ni quién vendrá (#66). */
export const alcanzaConPin = ({ desde, hasta }: Ventana, hoy: Fecha): boolean =>
  diasEntre(hoy, desde) >= -1 && diasEntre(hoy, hasta) <= DIAS_CON_PIN;

import { Dinero, formatearDinero } from '@gesthor/dominio';

import type { Detalle } from './actividad';

/** Solo se dice de quién es la caja si la contó otra persona. */
const deQuien = ({ referencia }: Detalle, autor: string | null | undefined): string =>
  referencia === null || referencia === autor ? 'su caja' : `la caja de ${referencia}`;

export const contoSuCaja = (detalle: Detalle, autor?: string | null): string =>
  `contó ${deQuien(detalle, autor)} y no cuadró`;
export const cerroSuCaja = (detalle: Detalle, autor?: string | null): string =>
  `cerró ${deQuien(detalle, autor)} ${detalle.cambios.length === 0 ? 'y todo cuadró' : 'con diferencias'}`;

const MOTIVO: Readonly<Record<string, string>> = {
  'cambio-mal-dado': 'se dio mal un cambio',
  'gasto-o-retiro': 'se sacó para un gasto o un retiro',
  'por-confirmar': 'el pago aún no aparece',
  'medio-equivocado': 'se anotó con otra forma de pago',
  'otro-turno': 'es de otro turno',
  'sin-explicacion': 'no se sabe',
};
export const motivoDeCaja = (motivo: string): string => MOTIVO[motivo] ?? motivo;

/** «faltaron $ 5.000»: en contra, faltó. */
export function diferenciaDeCaja(texto: string): string {
  const valor = Dinero.deTexto(texto);
  if (!valor.ok) return texto;
  const falta = valor.valor.esNegativo();
  const cuanto = formatearDinero(falta ? valor.valor.negar() : valor.valor);
  return `${falta ? 'faltaron' : 'sobraron'} ${cuanto.replace(/\s/g, '\u00a0')}`;
}

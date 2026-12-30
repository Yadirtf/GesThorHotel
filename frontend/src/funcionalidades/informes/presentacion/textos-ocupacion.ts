import type { Fecha } from '@gesthor/dominio';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';

import type { FilaOcupacion } from '../dominio/filas';
import type { DiaDeOcupacion } from '../dominio/ocupacion';

/** «62.4» → «62,4 %»; «80.0» → «80 %». El espacio no se parte. */
export const textoPorCiento = (valor: string): string =>
  `${valor.replace(/\.0$/, '').replace('.', ',')}\u00a0%`;

const MILES = new Intl.NumberFormat('es-CO', { useGrouping: 'always' });
/** «5.012», como el dinero. */
export const textoNumero = (n: number): string => MILES.format(n);

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

const MES = new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'UTC' });
/** «diciembre», y con el año si no es el de `noche`. */
export function textoMes(fecha: Fecha, noche: Fecha): string {
  const mes = MES.format(new Date(`${fecha}T00:00:00Z`));
  const ano = fecha.slice(0, 4);
  return ano === noche.slice(0, 4) ? mes : `${mes} de ${ano}`;
}
export const nombreDeFila = ({ fecha, esMes }: FilaOcupacion, noche: Fecha): string =>
  mayuscula(esMes ? textoMes(fecha, noche) : textoDiaSemana(fecha, noche));
const DIA_CORTO = new Intl.DateTimeFormat('es-CO', {
  ...{ day: 'numeric', month: 'short', timeZone: 'UTC' },
});
function textoDiaCorto(fecha: Fecha, noche: Fecha): string {
  // Hay navegadores que escriben «1 de dic» o «1 dic.».
  const partes = DIA_CORTO.formatToParts(new Date(`${fecha}T00:00:00Z`));
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  const texto = `${parte('day')} ${parte('month').replace(/\.$/, '')}`;
  const ano = fecha.slice(0, 4);
  return ano === noche.slice(0, 4) ? texto : `${texto} ${ano}`;
}
/** Bajo la gráfica, corto: con letra grande no caben dos «diciembre». */
export const extremoDeFila = ({ fecha, esMes }: FilaOcupacion, noche: Fecha): string =>
  esMes ? mayuscula(textoMes(fecha, noche)) : textoDiaCorto(fecha, noche);

export const NOTA = {
  estimado: 'Estimado',
  'por-venir': 'Por venir',
  'con-por-venir': 'Incluye días por venir',
} as const;

export const textoMasLleno = ({ fecha, ocupacion }: DiaDeOcupacion, noche: Fecha): string =>
  `El día más lleno fue el ${textoDiaSemana(fecha, noche)}: ${textoPorCiento(ocupacion ?? '0')}.`;

export const textoSinLlegada = (n: number): string =>
  n === 1
    ? '1 noche vendida es de una reserva sin check-in anotado. También cuenta aquí.'
    : `${textoNumero(n)} noches vendidas son de reservas sin check-in anotado. También cuentan aquí.`;

export const textoEstimado = (n: number): string =>
  `La ocupación de ${n === 1 ? '1 día' : `${n} días`} es un estimado: se calcula con las habitaciones que el hotel tiene hoy.`;

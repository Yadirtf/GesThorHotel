import type { Fecha } from '@gesthor/dominio';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';

import {
  type Apartadas,
  cuantasApartadas,
  type ErrorApartar,
  type RechazoApartar,
} from '../../dominio/apartadas';
import type { RechazoGrupo } from '../../dominio/grupo';
import { textoFalloGrupo, textoHabitaciones } from '../grupos/textos-grupo';
import type { TextoAviso } from '../textos-precio';

export const textoApartadas = (n: number): string =>
  n === 1 ? '1 habitación apartada' : `${n} habitaciones apartadas`;

/** «2 habitaciones y 3 apartadas»: lo vendido y lo que solo se guarda. */
export function textoVendidasYApartadas(vendidas: number, apartadas: number): string {
  if (apartadas === 0) return textoHabitaciones(vendidas);
  if (vendidas === 0) return textoApartadas(apartadas);
  return `${textoHabitaciones(vendidas)} y ${apartadas === 1 ? '1 apartada' : `${apartadas} apartadas`}`;
}

/** «3 Doble y 1 Familiar». */
export const textoTipos = ({ habitaciones }: Pick<Apartadas, 'habitaciones'>): string =>
  new Intl.ListFormat('es-CO').format(
    habitaciones.map(({ tipo, cuantas }) => `${cuantas} ${tipo}`),
  );

/** «hasta hoy» o «hasta el viernes 26 de diciembre». */
export const textoHasta = (hasta: Fecha, hoy: Fecha): string =>
  hasta === hoy ? 'hasta hoy' : `hasta el ${textoDiaSemana(hasta, hoy)}`;

export const tituloQuedaronApartadas = (lote: Apartadas, hoy: Fecha): string => {
  const n = cuantasApartadas(lote);
  return `${n === 1 ? 'Quedó' : 'Quedaron'} ${textoApartadas(n)} ${textoHasta(lote.hasta, hoy)}`;
};

type Propio = Exclude<RechazoApartar, RechazoGrupo> | 'agotada' | 'id-en-uso' | 'datos';
const PROPIOS: Readonly<Record<Propio, TextoAviso>> = {
  agotada: {
    titulo: 'Ya no alcanzan. No se apartó ninguna',
    detalle: 'Alguien acaba de vender alguna. Ajústalas y vuelve a intentarlo.',
  },
  'id-en-uso': {
    titulo: 'Ya habían quedado apartadas',
    detalle: 'Se guardaron con lo que elegiste primero. Mira el grupo antes de apartar más.',
  },
  'apartadas-no-encontradas': {
    titulo: 'No encontramos esas habitaciones apartadas',
    detalle: 'Pueden ser de otra sede. Vuelve a cargar el grupo.',
  },
  'ya-liberadas': {
    titulo: 'Ya volvieron a la venta',
    detalle: 'Se venció la fecha o alguien las liberó. Si todavía las quieren, apártalas otra vez.',
  },
  'cambio-entretanto': {
    titulo: 'Alguien más cambió la fecha',
    detalle: 'Mira la nueva antes de volver a cambiarla.',
  },
  'tope-apartadas-grupo': {
    titulo: 'Este grupo ya tiene muchas habitaciones apartadas por separado',
    detalle: 'Puede tener hasta 20 pedidos. Libera los que no necesite.',
  },
  'tope-apartadas-sede': {
    titulo: 'La sede ya tiene 100 pedidos de habitaciones apartadas',
    detalle: 'Libera los que ya no se necesiten para apartar más.',
  },
  plazo: {
    titulo: 'Revisa hasta cuándo se apartan',
    detalle: 'Puede ser de hoy al día en que llegan.',
  },
  datos: {
    titulo: 'Revisa lo elegido',
    detalle: 'Algo ya no es válido. Vuelve a elegir las fechas y las habitaciones.',
  },
};

const esPropio = (rechazo: RechazoApartar): rechazo is Propio => Object.hasOwn(PROPIOS, rechazo);

/** Por qué no se pudo y qué hacer. */
export function textoFalloApartar(error: ErrorApartar): TextoAviso {
  if (error.tipo !== 'rechazada') return textoFalloGrupo(error);
  const { rechazo } = error;
  return esPropio(rechazo) ? PROPIOS[rechazo] : textoFalloGrupo({ tipo: 'rechazada', rechazo });
}

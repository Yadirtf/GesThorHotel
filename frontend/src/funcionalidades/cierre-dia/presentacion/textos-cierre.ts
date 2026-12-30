import { type Dinero, type Fecha, sumarDias } from '@gesthor/dominio';

import { textoCuando, textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { textoFechas } from '@/funcionalidades/reservas';

import {
  type CajaSinCerrar,
  type Cierre,
  cuantosDias,
  type Dias,
  type ErrorCierre,
  loQueSigue,
} from '../dominio/cierre';
import { cobroDe, type Marca, type MarcaQuitada, type PedidoDeCierre } from '../dominio/marcas';

/** Con espacios que no se parten al final del renglón. */
const LAS_CINCO = '5:00\u00a0a.\u00a0m.';
const mayuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);
const cuantas = (n: number, una: string, varias: string): string =>
  `${n} ${n === 1 ? una : varias}`;

/** «Martes 29 de diciembre» o «Del viernes 26 al lunes 29 de diciembre». */
export const textoDias = (dias: Dias, hoy: Fecha): string =>
  mayuscula(
    dias.desde === dias.hasta
      ? textoDiaSemana(dias.desde, hoy)
      : textoFechas({ entrada: dias.desde, salida: dias.hasta }, hoy),
  );
export const verboCerrar = (dias: Dias): string => {
  const n = cuantosDias(dias);
  return n === 1 ? 'Cerrar el día' : `Cerrar ${n} días`;
};
/** «el martes 29 de diciembre» o «4 días». */
const loCerrado = (dias: Dias, hoy: Fecha): string => {
  const n = cuantosDias(dias);
  return n === 1 ? `el ${textoDiaSemana(dias.desde, hoy)}` : `${n} días`;
};

export function descripcionDe({ porCerrar, ultimoCerrado }: Cierre, hoy: Fecha): string {
  if (porCerrar) {
    const cuales = textoDias(porCerrar, hoy);
    return cuantosDias(porCerrar) === 1
      ? `${cuales}. Nada de lo que falte impide cerrar.`
      : `${cuales}. Se cierran juntos y nada de lo que falte lo impide.`;
  }
  return ultimoCerrado
    ? `El último día cerrado es el ${textoDiaSemana(ultimoCerrado, hoy)}.`
    : 'Todavía no hay un día que haya terminado.';
}

/** De madrugada, el que sigue ya es «ayer» y se cierra a las 5:00 a. m. de hoy. */
export function cuandoSigue(ultimo: Fecha, hoy: Fecha): string {
  const { dia, abre } = loQueSigue(ultimo);
  const cual =
    abre === hoy
      ? 'hoy'
      : abre === sumarDias(hoy, 1)
        ? 'mañana'
        : `el ${textoDiaSemana(abre, hoy)}`;
  return `El ${textoDiaSemana(dia, hoy)} se puede cerrar desde las ${LAS_CINCO} de ${cual}.`.replace(
    'de el ',
    'del ',
  );
}

export const textoCaja = ({ abiertaEn }: CajaSinCerrar): string =>
  `Abierta desde el ${textoCuando(abiertaEn)}`;

export const textoNoLlego = (penalidad: Dinero): string =>
  penalidad.esCero()
    ? 'No llegó. No se cobra nada'
    : `No llegó. Corresponde cobrar ${textoDinero(penalidad)}`;
export const textoPlazo = (hastaCuando: Fecha, hoy: Fecha): string =>
  hastaCuando === hoy
    ? 'Hoy es el último día para marcar que no llegó.'
    : `Puedes marcarlo hasta el ${textoDiaSemana(hastaCuando, hoy)}.`;

/** En la barra: qué va a pasar con cada llegada. */
export function textoEstado(marcadas: number, { llegadas, hayMasLlegadas }: Cierre): string | null {
  const pendientes = llegadas.length - marcadas;
  const hechas = marcadas > 0 ? cuantas(marcadas, 'marcada', 'marcadas') : null;
  const faltan =
    pendientes === 0 || hayMasLlegadas
      ? null
      : hechas
        ? cuantas(pendientes, 'queda pendiente', 'quedan pendientes')
        : cuantas(pendientes, 'llegada queda pendiente', 'llegadas quedan pendientes');
  return [hechas, faltan].filter(Boolean).join(' · ') || null;
}

export function textoQuitada({ numero, porque, ahora }: MarcaQuitada): string {
  const motivos = {
    resuelta: 'ya no está pendiente.',
    vencida: 'ya no se puede marcar que no llegó.',
    cobro: `ahora ${ahora && !ahora.esCero() ? `corresponde cobrar ${textoDinero(ahora)}` : 'no se cobra nada'}. Márcala de nuevo si no llegó.`,
    senales: 'quizá sí llegó. Revísala antes de marcarla.',
  };
  return `Reserva ${numero}: ${motivos[porque]}`;
}

export const nombreDe = ({ habitacion, huesped, numero }: Marca): string =>
  `${habitacion ? `${habitacion} · ` : ''}${huesped ?? `Reserva ${numero}`}`;

export const tituloPregunta = (pedido: PedidoDeCierre, hoy: Fecha): string =>
  `¿Cerrar ${loCerrado(pedido, hoy)}?`;

const A_TU_NOMBRE = 'El cierre queda a tu nombre y no se vuelve a abrir.';
/** Lo que se va a hacer, con sus consecuencias. */
export function textoPregunta(
  pedido: PedidoDeCierre,
  { llegadas, hayMasLlegadas }: Cierre,
  hoy: Fecha,
): string {
  const { marcas } = pedido;
  const cuales = cuantosDias(pedido) === 1 ? '' : `${textoDias(pedido, hoy)}. `;
  if (marcas.length > 0) {
    const cobro = cobroDe(marcas);
    const cobrar = cobro.esCero()
      ? 'No se cobra nada.'
      : `Corresponde cobrar ${textoDinero(cobro)}${marcas.length > 1 ? ' en total' : ''}; queda en ${marcas.length > 1 ? 'la cuenta de cada una' : 'su cuenta'}, no se cobra ahora.`;
    return `No se puede deshacer. ${cuales}Marcaste que ${cuantas(marcas.length, 'reserva no llegó', 'reservas no llegaron')}. ${cobrar}`;
  }
  const faltan = hayMasLlegadas ? 'más de 100' : String(llegadas.length);
  const pendientes =
    llegadas.length === 0
      ? ''
      : `No marcaste a nadie como que no llegó. ${llegadas.length === 1 ? 'Queda 1 llegada pendiente' : `Quedan ${faltan} llegadas pendientes`} y puedes resolver${llegadas.length === 1 ? 'la' : 'las'} después. `;
  return `${cuales}${pendientes}${A_TU_NOMBRE}`;
}
/** Debajo de la lista de marcadas: lo demás que pasa al cerrar. */
export function textoAlMarcar(marcadas: number, { llegadas, hayMasLlegadas }: Cierre): string {
  const faltan = llegadas.length - marcadas;
  const libres = marcadas === 1 ? 'Su habitación queda libre' : 'Sus habitaciones quedan libres';
  const pendientes = hayMasLlegadas
    ? 'Quedan otras llegadas pendientes. '
    : faltan > 0
      ? `${cuantas(faltan, 'llegada queda pendiente', 'llegadas quedan pendientes')}. `
      : '';
  return `${libres} para vender. ${pendientes}${A_TU_NOMBRE}`;
}

export const tituloHecho = (pedido: PedidoDeCierre, hoy: Fecha): string =>
  `Cerraste ${loCerrado(pedido, hoy)}`;
export function textosHecho({ marcas }: PedidoDeCierre, quedo: Cierre): readonly string[] {
  const cobro = cobroDe(marcas);
  const n = quedo.llegadas.length;
  return [
    marcas.length > 0 &&
      `${cuantas(marcas.length, 'reserva quedó como que no llegó', 'reservas quedaron como que no llegaron')}. ${
        cobro.esCero()
          ? 'No se cobra nada.'
          : `Corresponde cobrar ${textoDinero(cobro)}; queda en ${marcas.length > 1 ? 'sus cuentas' : 'su cuenta'}.`
      }`,
    n > 0 &&
      `${n === 1 ? 'Queda 1 llegada pendiente' : `Quedan ${quedo.hayMasLlegadas ? 'más de 100' : n} llegadas pendientes`}. Puedes resolver${n === 1 ? 'la' : 'las'} aquí.`,
    quedo.porCerrar !== null && 'Todavía faltan días por cerrar. Abajo ves los siguientes.',
  ].filter((texto) => texto !== false);
}

export const NO_CARGO: Readonly<Partial<Record<ErrorCierre, string>>> = {
  'sin-conexion': 'Revisa tu internet y vuelve a intentarlo.',
  'muy-seguido': 'Hiciste muchas consultas seguidas. Espera un minuto y vuelve a intentarlo.',
  'sin-permiso': 'Tu rol ya no puede cerrar el día. Pídele al dueño que lo revise.',
  'pide-contrasena': 'Entra de nuevo con tu contraseña para ver el cierre.',
};
export const NO_CARGO_OTRO = 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.';

/** La API dijo que no y no se cerró nada. */
export const NO_CERRO: Readonly<
  Record<
    Exclude<ErrorCierre, 'sin-conexion' | 'inesperado'>,
    { readonly titulo: string; readonly detalle: string }
  >
> = {
  cambio: {
    titulo: 'Algo cambió y no se cerró nada',
    detalle: 'Revisa lo que ves abajo y vuelve a cerrar.',
  },
  'ya-cerrado': {
    titulo: 'Otra persona ya cerró',
    detalle:
      'No todas tus marcas de «No llegó» quedaron. Las reservas que siguen abajo están pendientes: resuélvelas una por una.',
  },
  'nada-por-cerrar': {
    titulo: 'Ese día todavía no termina',
    detalle: `Se puede cerrar desde las ${LAS_CINCO} No se cambió nada.`,
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos intentos seguidos',
    detalle: 'No se cerró nada. Espera un minuto y vuelve a intentarlo.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para cerrar el día',
    detalle: 'No se cerró nada. Pídele al dueño que revise tu rol.',
  },
  'pide-contrasena': {
    titulo: 'Esto se hace con contraseña',
    detalle: 'No se cerró nada. Entra de nuevo con tu contraseña.',
  },
};
export const EN_DUDA = {
  titulo: 'No sabemos si se cerró',
  detalle: 'No lo des por hecho todavía. Reintentar no lo hace dos veces.',
} as const;

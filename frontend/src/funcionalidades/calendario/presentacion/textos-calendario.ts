import { type Fecha, sumarDias } from '@gesthor/dominio';

import { textoNoches, textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDia, textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import type { NombreIcono } from '@/compartido/ui/iconos';
import { nombreGrupo, quienEs, textoFechas } from '@/funcionalidades/reservas';

import type {
  ApartadaCalendario,
  DejadaCalendario,
  EstadiaCalendario,
} from '../dominio/calendario';
import type { EstadiaEnHabitacion } from '../dominio/dejadas';
import type { HabitacionDelDia } from '../dominio/del-dia';
import type { Hueco } from '../dominio/hueco';
import type { Situacion } from '../dominio/situacion';

/** Icono y palabra además del color: así se distinguen en blanco y negro. */
export const ASPECTO: Readonly<
  Record<
    Situacion,
    { readonly texto: string; readonly icono: NombreIcono; readonly clases: string }
  >
> = {
  'llega-hoy': {
    texto: 'Llega hoy',
    icono: 'flecha',
    clases: 'border-info-texto bg-info-fondo text-info-texto',
  },
  'en-curso': {
    texto: 'En curso',
    icono: 'cama',
    clases: 'border-exito-texto bg-exito-fondo text-exito-texto',
  },
  // Debía haber llegado y nadie lo anotó.
  'sin-check-in': {
    texto: 'Sin check-in',
    icono: 'alerta',
    clases: 'border-advertencia-texto bg-advertencia-fondo text-advertencia-texto',
  },
  'sale-hoy': {
    texto: 'Sale hoy',
    icono: 'salir',
    clases: 'border-advertencia-texto bg-advertencia-fondo text-advertencia-texto',
  },
  'ya-salio': {
    texto: 'Ya salió',
    icono: 'check',
    clases: 'border-borde bg-superficie-alterna text-texto-suave',
  },
  'por-llegar': {
    texto: 'Por llegar',
    icono: 'reloj',
    clases: 'border-borde-control bg-superficie text-texto',
  },
  terminada: {
    texto: 'Terminada',
    icono: 'check',
    clases: 'border-borde bg-superficie-alterna text-texto-suave',
  },
};

/** Rayado: esas noches no se venden. */
export const NO_SE_VENDE =
  'bg-superficie-alterna bg-[repeating-linear-gradient(135deg,var(--borde)_0_1px,transparent_1px_7px)]';

/** Lo que oye quien usa lector de pantalla al pasar por una reserva. */
export const describirEstadia = (e: EstadiaCalendario, situacion: Situacion, hoy: Fecha): string =>
  `${quienEs(e)}, ${textoPersonas(e.personas)}, ${textoFechas(e, hoy)}. ${ASPECTO[situacion].texto}`;

export const APARTADA = {
  texto: 'Apartada',
  icono: 'etiqueta',
  clases: 'border-dashed border-borde-control bg-superficie-alterna text-texto',
} as const;
export const describirApartada = (a: ApartadaCalendario, hoy: Fecha): string =>
  `Apartada para el ${enFrase(nombreGrupo(a.grupo))}, ${textoFechas(a, hoy)}`;
/** Durmió aquí y ya está en otra (#103). */
export const DEJADA = {
  texto: 'Pasó a otra',
  icono: 'derecha',
  clases: 'border-dashed border-borde-control bg-superficie text-texto-suave',
} as const;
export const describirDejada = (
  { desde, hasta }: DejadaCalendario,
  ahora: EstadiaEnHabitacion | null,
  hoy: Fecha,
): string => {
  const cuando = textoFechas({ entrada: desde, salida: hasta }, hoy);
  return ahora
    ? `${quienEs(ahora.estadia)} durmió aquí, ${cuando}. Pasó a la ${ahora.habitacion.numero}`
    : `Alguien durmió aquí, ${cuando}. Pasó a otra habitación`;
};

/** «grupo de Luz…» dentro de una frase. */
export const enFrase = (nombre: string): string => nombre.replace(/^G/, 'g');

export const describirHueco = (numero: string, { entrada, salida }: Hueco, hoy: Fecha): string =>
  `Reservar la ${numero}, libre ${textoFechas({ entrada, salida }, hoy)}`;

/** «Libre 3 noches, hasta el lunes 28 de diciembre». */
export function textoLibre(
  { hasta, noches, oMas }: NonNullable<HabitacionDelDia['libre']>,
  hoy: Fecha,
) {
  return oMas
    ? `Libre ${textoNoches(noches)} o más`
    : `Libre ${textoNoches(noches)}, hasta el ${textoDiaSemana(hasta, hoy)}`;
}

/** «22 al 28 de diciembre» o «28 de diciembre al 10 de enero de 2027»: dónde se está. */
export function textoVentana(desde: Fecha, hasta: Fecha, hoy: Fecha): string {
  const ultimo = sumarDias(hasta, -1);
  const mismoMes = desde.slice(0, 7) === ultimo.slice(0, 7);
  const primero = mismoMes ? numeroDelDia(desde) : textoDia(desde, hoy);
  return `${primero} al ${textoDia(ultimo, hoy)}`;
}

/** «Hoy, martes 22 de diciembre». */
export function textoDelDia(dia: Fecha, hoy: Fecha): string {
  const escrito = textoDiaSemana(dia, hoy);
  if (dia === hoy) return `Hoy, ${escrito}`;
  if (dia === sumarDias(hoy, 1)) return `Mañana, ${escrito}`;
  if (dia === sumarDias(hoy, -1)) return `Ayer, ${escrito}`;
  return escrito.charAt(0).toUpperCase() + escrito.slice(1);
}

const formato = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CO', { ...opciones, timeZone: 'UTC' });
const SEMANA = formato({ weekday: 'short' });
const instante = (dia: Fecha) => new Date(`${dia}T00:00:00Z`);
/** «mar». */
export const diaCorto = (dia: Fecha): string => SEMANA.format(instante(dia)).replace('.', '');
export const numeroDelDia = (dia: Fecha): string => String(Number(dia.slice(8)));

/** «2 al 5 ene»: para lo que cabe en una celda. */
export const fechasCortas = (entrada: Fecha, salida: Fecha): string => {
  const mismoMes = entrada.slice(0, 7) === salida.slice(0, 7);
  return `${mismoMes ? numeroDelDia(entrada) : mesCorto(entrada)} al ${mesCorto(salida)}`;
};
const MES = new Intl.DateTimeFormat('es-CO', { month: 'short', timeZone: 'UTC' });
const mesCorto = (dia: Fecha): string =>
  `${numeroDelDia(dia)} ${MES.format(instante(dia)).replace('.', '')}`;

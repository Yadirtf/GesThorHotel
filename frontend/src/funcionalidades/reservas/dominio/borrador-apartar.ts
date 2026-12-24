import type { Fecha } from '@gesthor/dominio';
import { leerFecha, sumarDias } from '@gesthor/dominio';

import {
  errorNochesApartadas,
  errorPlazo,
  MAXIMO_APARTADAS,
  type PedidoApartar,
  plazoPropuesto,
} from './apartadas';
import type { HuespedDeReserva } from './borrador';
import type { BorradorGrupo } from './borrador-grupo';
import { type FechasEscritas, leerEstadia, validarFechas } from './estadia';
import type { Cotizacion, TipoCotizado } from './reserva';

/** Lo que se va llenando para apartar. Vive solo en la memoria de la app: lleva el nombre de un huésped. */
export interface BorradorApartar extends FechasEscritas {
  /** Los mismos en cada intento: repetirlo no aparta dos veces. */
  readonly bloqueoId: string;
  readonly grupoId: string;
  /** null: no lo ha tocado, y sigue a la entrada. */
  readonly hasta: string | null;
  /** Cuántas de cada tipo. */
  readonly cuantas: Readonly<Record<string, number>>;
  readonly huesped: HuespedDeReserva | null;
  readonly sinDatos: boolean;
  /** Lo que se mandó sin tener respuesta: pudo quedar. Hasta saberlo solo se repite igual, no se cambia. */
  readonly enDuda: PedidoApartar | null;
}

export const borradorApartar = (
  nuevoId: () => string,
  hoy: Fecha,
  existente: { readonly grupoId: string; readonly fechas: FechasEscritas | null } | null,
): BorradorApartar => ({
  bloqueoId: nuevoId(),
  grupoId: existente?.grupoId ?? nuevoId(),
  entrada: existente?.fechas?.entrada ?? hoy,
  salida: existente?.fechas?.salida ?? sumarDias(hoy, 1),
  hasta: null,
  cuantas: {},
  huesped: null,
  sinDatos: false,
  enDuda: null,
});

/** Lo que ya había elegido para reservar, si aquí no ha empezado otra cosa. */
export function desdeGrupo(
  previo: BorradorApartar,
  { entrada, salida, elecciones, huesped, sinDatos }: BorradorGrupo,
): BorradorApartar {
  if (previo.enDuda || totalPorApartar(previo) > 0) return previo;
  const cuantas = Object.fromEntries(
    Object.entries(elecciones).map(([tipoId, eleccion]) => [tipoId, eleccion.cuantas]),
  );
  return { ...previo, entrada, salida, hasta: null, cuantas, huesped, sinDatos };
}

/** Lo que hay libre. Sin precio también se aparta: se le pone antes de que confirmen. */
export const apartables = ({ tipos, estanciaMinima }: Cotizacion): readonly TipoCotizado[] =>
  estanciaMinima === null ? tipos.filter(({ libres }) => libres > 0) : [];

export const totalPorApartar = ({ cuantas }: Pick<BorradorApartar, 'cuantas'>): number =>
  Object.values(cuantas).reduce((suma, n) => suma + n, 0);

export interface Faltante {
  readonly tipoId: string;
  readonly nombre: string;
  readonly libres: number;
  readonly pedidas: number;
}
/** De lo elegido, lo que ya no alcanza. */
export const faltantes = (
  { cuantas }: Pick<BorradorApartar, 'cuantas'>,
  cotizacion: Cotizacion | null,
): readonly Faltante[] => {
  if (!cotizacion) return [];
  const hay = new Map(apartables(cotizacion).map((t) => [t.tipoId, t.libres]));
  return Object.entries(cuantas).flatMap(([tipoId, pedidas]) => {
    const libres = hay.get(tipoId) ?? 0;
    const nombre = cotizacion.tipos.find((t) => t.tipoId === tipoId)?.nombre;
    return pedidas > libres
      ? [{ tipoId, libres, pedidas, nombre: nombre ?? 'Una de las que elegiste' }]
      : [];
  });
};

export const ajustarApartadas = (
  { cuantas }: Pick<BorradorApartar, 'cuantas'>,
  faltan: readonly Faltante[],
): BorradorApartar['cuantas'] => ({
  ...cuantas,
  ...Object.fromEntries(faltan.map(({ tipoId, libres }) => [tipoId, libres])),
});

/** Lo escrito o, si no lo ha tocado, lo que se propone. */
export function plazoDe({ hasta, entrada }: BorradorApartar, hoy: Fecha): string {
  const llegan = leerFecha(entrada);
  return hasta ?? (llegan ? plazoPropuesto(llegan, hoy) : '');
}

export interface ContextoApartar {
  readonly hoy: Fecha;
  readonly cotizacion: Cotizacion | null;
  readonly registrando: boolean;
  /** El grupo ya existe y ya tiene quien responda. */
  readonly agregando: boolean;
}
export type ErroresApartar = Partial<
  Readonly<Record<'entrada' | 'salida' | 'habitaciones' | 'hasta' | 'huesped', string>>
>;

export function validarFechasApartar(
  borrador: FechasEscritas,
  hoy: Fecha,
): Pick<ErroresApartar, 'entrada' | 'salida'> {
  const estadia = leerEstadia(borrador, hoy);
  return estadia ? errorNochesApartadas(estadia, hoy) : validarFechas(borrador, hoy);
}

/** Lo que se avisa al salir de un campo de fecha. El plazo solo cuenta si ya lo tocó. */
export function validarFechasYPlazo(borrador: BorradorApartar, hoy: Fecha): ErroresApartar {
  const fechas = validarFechasApartar(borrador, hoy);
  const entrada = leerFecha(borrador.entrada);
  const hasta =
    borrador.hasta !== null && entrada && !fechas.entrada
      ? errorPlazo(borrador.hasta, entrada, hoy)
      : null;
  return { ...fechas, ...(hasta ? { hasta } : {}) };
}

function faltaElegir(borrador: BorradorApartar, cotizacion: Cotizacion | null): string | null {
  if (!cotizacion) return 'Espera a que aparezca lo que hay libre.';
  if (faltantes(borrador, cotizacion).length > 0) return 'Ajusta las que ya no alcanzan.';
  const elegidas = totalPorApartar(borrador);
  if (elegidas > MAXIMO_APARTADAS) return `Aparta hasta ${MAXIMO_APARTADAS} de una vez.`;
  return elegidas === 0 ? 'Elige al menos una habitación.' : null;
}

/** Lo que falta, en el orden de la pantalla. */
export function validarApartar(
  borrador: BorradorApartar,
  { hoy, cotizacion, registrando, agregando }: ContextoApartar,
): ErroresApartar {
  const fechas = validarFechasApartar(borrador, hoy);
  const entrada = leerFecha(borrador.entrada);
  const bien = Object.keys(fechas).length === 0 && entrada !== null;
  const habitaciones = bien ? faltaElegir(borrador, cotizacion) : null;
  const hasta = bien ? errorPlazo(plazoDe(borrador, hoy), entrada, hoy) : null;
  const responde = agregando || borrador.huesped !== null || borrador.sinDatos;
  return {
    ...fechas,
    ...(habitaciones ? { habitaciones } : {}),
    ...(hasta ? { hasta } : {}),
    ...(responde
      ? {}
      : {
          huesped: registrando
            ? 'Guarda al huésped antes de apartar.'
            : 'Busca a quien responde por el grupo o sigue sin sus datos.',
        }),
  };
}

/** Lo que se le manda a la API; null si aún falta algo. */
export function pedidoApartar(
  borrador: BorradorApartar,
  contexto: ContextoApartar,
): PedidoApartar | null {
  const { hoy, agregando } = contexto;
  const estadia = leerEstadia(borrador, hoy);
  const hasta = leerFecha(plazoDe(borrador, hoy));
  if (!estadia || !hasta) return null;
  if (Object.keys(validarApartar(borrador, contexto)).length > 0) return null;
  const { bloqueoId, grupoId, huesped, cuantas } = borrador;
  return {
    ...{ ...estadia, bloqueoId, grupoId, hasta },
    ...(agregando ? {} : { responsableId: huesped?.huespedId ?? null }),
    habitaciones: Object.entries(cuantas)
      .filter(([, n]) => n > 0)
      .map(([tipoId, n]) => ({ tipoId, cuantas: n })),
  };
}

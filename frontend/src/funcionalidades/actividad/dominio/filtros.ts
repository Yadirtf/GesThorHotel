import { diasEntre, type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

import { type Consulta, type Grupo, GRUPOS } from './actividad';

export const PERIODOS = ['hoy', 'semana', 'mes', 'elegir'] as const;
export type Periodo = (typeof PERIODOS)[number];

/** Lo que va en la dirección: al recargar, volver o compartir la pantalla se ve lo mismo. Vacío: los últimos 7 días. */
export interface Filtros {
  readonly periodo?: Periodo;
  /** Solo con `elegir`, tal como están en los campos. */
  readonly desde?: string;
  readonly hasta?: string;
  readonly persona?: string;
  readonly tipo?: Grupo;
}

/** El tope de la API: un trimestre por consulta. */
export const MAXIMO_DIAS = 92;
const DIAS_ATRAS = { hoy: 0, semana: 6, mes: 29 } as const;

const uno = <T extends string>(valor: unknown, posibles: readonly T[]): T | undefined =>
  posibles.find((p) => p === valor);
const FORMA_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const FORMA_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const conForma = (valor: unknown, forma: RegExp): string | undefined =>
  typeof valor === 'string' && forma.test(valor) ? valor : undefined;

/** La dirección la puede escribir cualquiera: lo que no se entiende se ignora. */
export function leerFiltros(busqueda: Readonly<Record<string, unknown>>): Filtros {
  const periodo = uno(busqueda.periodo, PERIODOS);
  const persona = conForma(busqueda.persona, FORMA_ID);
  const tipo = uno(busqueda.tipo, GRUPOS);
  const [desde, hasta] = [
    conForma(busqueda.desde, FORMA_FECHA),
    conForma(busqueda.hasta, FORMA_FECHA),
  ];
  return limpiar({ periodo, persona, tipo, ...(periodo === 'elegir' ? { desde, hasta } : {}) });
}

/** Sin claves vacías ni lo que ya es lo de siempre: la dirección queda corta. */
export function limpiar(filtros: {
  readonly [K in keyof Filtros]?: Filtros[K] | undefined;
}): Filtros {
  const { periodo, desde, hasta, persona, tipo } = filtros;
  return {
    ...(periodo && periodo !== 'semana' ? { periodo } : {}),
    ...(periodo === 'elegir' && desde ? { desde } : {}),
    ...(periodo === 'elegir' && hasta ? { hasta } : {}),
    ...(persona ? { persona } : {}),
    ...(tipo ? { tipo } : {}),
  };
}

export const hayFiltros = (filtros: Filtros): boolean => Object.keys(limpiar(filtros)).length > 0;

/** Al pasar a elegir fechas se parte de las que se estaban viendo: nunca de dos campos vacíos. */
export function conPeriodo(filtros: Filtros, periodo: Periodo, hoy: Fecha): Filtros {
  const { persona, tipo } = filtros;
  if (periodo !== 'elegir') return limpiar({ periodo, persona, tipo });
  const { periodo: previo = 'semana' } = filtros;
  const dias = previo === 'elegir' ? 6 : DIAS_ATRAS[previo];
  return limpiar({ periodo, persona, tipo, desde: sumarDias(hoy, -dias), hasta: hoy });
}

/** Qué está mal en las fechas elegidas; undefined si nada. */
export function errorDeFechas({ periodo, desde, hasta }: Filtros): string | undefined {
  if (periodo !== 'elegir') return undefined;
  const [primera, ultima] = [leerFecha(desde ?? ''), leerFecha(hasta ?? '')];
  if (!primera || !ultima) return 'Elige las dos fechas.';
  if (ultima < primera) return 'La fecha final debe ser igual o posterior a la inicial.';
  if (diasEntre(primera, ultima) >= MAXIMO_DIAS) return `Elige hasta ${MAXIMO_DIAS} días.`;
  return undefined;
}

/** Lo que se le pide a la API; null si las fechas aún no sirven. */
export function aConsulta(filtros: Filtros, hoy: Fecha): Consulta | null {
  if (errorDeFechas(filtros)) return null;
  const { periodo = 'semana', persona, tipo } = filtros;
  const dias =
    periodo === 'elegir'
      ? { desde: filtros.desde ?? '', hasta: filtros.hasta ?? '' }
      : { desde: sumarDias(hoy, -DIAS_ATRAS[periodo]), hasta: hoy };
  return { ...dias, ...(persona ? { miembroId: persona } : {}), ...(tipo ? { grupo: tipo } : {}) };
}

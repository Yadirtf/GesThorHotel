import type { GrupoBusqueda } from '@/compartido/dominio/grupo-busqueda';

export type Situacion =
  | 'vacio'
  | 'buscando'
  | 'resultados'
  | 'nada'
  | 'sin-conexion'
  /** Aún no alcanza para buscar. */
  | 'faltan-letras'
  | 'falta-numero'
  /** Con PIN, el nombre de un huésped no se busca. */
  | 'nombre-con-pin';

export interface Resumen {
  readonly situacion: Situacion;
  readonly anuncio: string;
}

const ANUNCIO: Readonly<Record<Exclude<Situacion, 'resultados'>, string>> = {
  vacio: '',
  buscando: '',
  nada: 'No encontramos nada con eso',
  'sin-conexion': 'No hay conexión',
  'faltan-letras': 'Escribe al menos 3 letras.',
  'falta-numero': 'Escribe el número completo.',
  'nombre-con-pin': 'Para buscar por nombre, entra con tu contraseña.',
};

function situacionDe(
  texto: string,
  vigente: boolean,
  grupos: readonly GrupoBusqueda[],
  { huespedes, conPin }: { readonly huespedes: boolean; readonly conPin: boolean },
): Situacion {
  if (!texto) return 'vacio';
  // Lo que respondió a un texto anterior no dice nada de este.
  if (!vigente) return 'buscando';
  const activos = grupos.filter(({ estado }) => estado !== 'quieto');
  const alguno = (estado: GrupoBusqueda['estado']) => activos.some((g) => g.estado === estado);
  if (activos.some(({ filas }) => filas.length > 0)) return 'resultados';
  if (alguno('cargando')) return 'buscando';
  if (alguno('sin-conexion')) return 'sin-conexion';
  // Un grupo que falló se muestra con su «Reintentar»: no es que no haya nada.
  if (alguno('fallo') || alguno('muy-seguido')) return 'resultados';
  const esNombre = huespedes && !/\p{N}/u.test(texto);
  if (esNombre && conPin) return 'nombre-con-pin';
  if (esNombre && !/\p{L}{3}/u.test(texto)) return 'faltan-letras';
  return activos.length === 0 ? 'falta-numero' : 'nada';
}

/** Qué se le dice a la persona con lo que respondió cada grupo. */
export function resumir(
  texto: string,
  vigente: boolean,
  grupos: readonly GrupoBusqueda[],
  quien: { readonly huespedes: boolean; readonly conPin: boolean },
): Resumen {
  const situacion = situacionDe(texto.trim(), vigente, grupos, quien);
  if (situacion !== 'resultados') return { situacion, anuncio: ANUNCIO[situacion] };
  const cuantos = grupos.reduce((suma, { filas }) => suma + filas.length, 0);
  if (grupos.some(({ estado }) => estado === 'cargando')) return { situacion, anuncio: '' };
  if (cuantos === 0) return { situacion, anuncio: 'No pudimos buscar' };
  const anuncio = cuantos === 1 ? '1 resultado' : `${String(cuantos)} resultados`;
  return { situacion, anuncio: grupos.some(({ nota }) => nota) ? `${anuncio}. Hay más.` : anuncio };
}

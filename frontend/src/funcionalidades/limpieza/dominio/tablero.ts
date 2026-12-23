import {
  ESTADOS,
  type EstadoLimpieza,
  type HabitacionTablero,
  type Tablero,
} from './estado-limpieza';

/** Lo que va en la dirección: al recargar o volver se ve lo mismo. */
export interface Filtros {
  readonly estado?: EstadoLimpieza;
  readonly piso?: string;
}

const FORMA_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** La dirección la puede escribir cualquiera: lo que no se entiende se ignora. */
export function leerFiltros(busqueda: Readonly<Record<string, unknown>>): Filtros {
  const estado = ESTADOS.find((e) => e === busqueda.estado);
  const { piso } = busqueda;
  return {
    ...(estado ? { estado } : {}),
    ...(typeof piso === 'string' && FORMA_ID.test(piso) ? { piso } : {}),
  };
}

export interface GrupoPiso<H extends HabitacionTablero = HabitacionTablero> {
  readonly pisoId: string | null;
  readonly nombre: string;
  readonly habitaciones: readonly H[];
}

/** Las habitaciones por piso, en el orden de la API: nada cambia de lugar al cambiar de estado. */
export function porPiso<H extends HabitacionTablero>({
  pisos,
  habitaciones,
}: {
  readonly pisos: Tablero['pisos'];
  readonly habitaciones: readonly H[];
}): readonly GrupoPiso<H>[] {
  const conPiso = pisos.map(({ pisoId, nombre }) => ({
    pisoId,
    nombre,
    habitaciones: habitaciones.filter((h) => h.pisoId === pisoId),
  }));
  const conocidos = new Set(pisos.map(({ pisoId }) => pisoId));
  const sueltas = habitaciones.filter(({ pisoId }) => pisoId === null || !conocidos.has(pisoId));
  const usados = conPiso.filter((grupo) => grupo.habitaciones.length > 0);
  if (sueltas.length === 0) return usados;
  const nombre = usados.length > 0 ? 'Sin piso' : 'Todas las habitaciones';
  return [...usados, { pisoId: null, nombre, habitaciones: sueltas }];
}

/** Las que empiezan por lo que se escribió. La que se llama justo así va primero. */
export function porNumero(
  habitaciones: readonly HabitacionTablero[],
  texto: string,
): readonly HabitacionTablero[] {
  const buscado = texto.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!buscado) return [];
  const empiezan = habitaciones.filter(({ numero }) => numero.toUpperCase().startsWith(buscado));
  const exacta = ({ numero }: HabitacionTablero) => numero.toUpperCase() === buscado;
  return [...empiezan.filter(exacta), ...empiezan.filter((h) => !exacta(h))];
}

export type Cuentas = Readonly<Record<EstadoLimpieza | 'todas', number>>;

export function contar(habitaciones: readonly HabitacionTablero[]): Cuentas {
  const cuantas = (estado: EstadoLimpieza) =>
    habitaciones.filter((h) => h.estado === estado).length;
  return {
    todas: habitaciones.length,
    sucia: cuantas('sucia'),
    limpia: cuantas('limpia'),
    inspeccionada: cuantas('inspeccionada'),
    'fuera-de-servicio': cuantas('fuera-de-servicio'),
  };
}

/**
 * Lo que se ve con el filtro puesto. Las que la persona acaba de cambiar (`retenidas`) siguen en su lugar aunque ya
 * no cumplan: si se fueran, la siguiente quedaría bajo el dedo.
 */
export function visibles(
  habitaciones: readonly HabitacionTablero[],
  estado: EstadoLimpieza | undefined,
  retenidas: ReadonlySet<string>,
): readonly HabitacionTablero[] {
  if (!estado) return habitaciones;
  return habitaciones.filter((h) => h.estado === estado || retenidas.has(h.habitacionId));
}

export function conEstado(tablero: Tablero, habitacionId: string, estado: EstadoLimpieza): Tablero {
  return {
    ...tablero,
    habitaciones: tablero.habitaciones.map((h) =>
      h.habitacionId === habitacionId ? { ...h, estado } : h,
    ),
  };
}

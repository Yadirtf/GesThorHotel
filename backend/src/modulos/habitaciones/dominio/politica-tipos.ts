import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorInventario, errorInventario } from './errores-inventario';
import {
  AMENIDADES,
  type Amenidad,
  type Camas,
  CLASES_CAMA,
  type DatosTipo,
  type Inventario,
  MAXIMO_CAMAS,
  MAXIMO_CAPACIDAD,
  MAXIMO_POR_CLASE,
  MAXIMO_TIPOS,
  type TipoHabitacion,
} from './inventario';
import { leerNombre, mismoNombre } from './nombres';

const entre = (n: number, minimo: number, maximo: number): boolean =>
  Number.isInteger(n) && n >= minimo && n <= maximo;

/** Solo las clases que hay, siempre en el mismo orden. null si la cuenta no es posible. */
function leerCamas(camas: Camas): Camas | null {
  const hay = CLASES_CAMA.flatMap((clase) => {
    const cuantas = camas[clase];
    return cuantas === undefined ? [] : [[clase, cuantas] as const];
  });
  const total = hay.reduce((suma, [, n]) => suma + n, 0);
  return hay.every(([, n]) => entre(n, 1, MAXIMO_POR_CLASE)) && entre(total, 1, MAXIMO_CAMAS)
    ? Object.fromEntries(hay)
    : null;
}

/** Sin repetir y en el orden de la lista. */
const leerAmenidades = (elegidas: readonly Amenidad[]): readonly Amenidad[] =>
  AMENIDADES.filter((a) => elegidas.includes(a));

/** Los datos completos de un tipo, válidos y sin chocar con los demás de la sede. */
function validarDatos(
  datos: DatosTipo,
  otros: readonly TipoHabitacion[],
): Resultado<DatosTipo, ErrorInventario> {
  const nombre = leerNombre(datos.nombre, 2, 60);
  if (nombre === null) return fallo(errorInventario('tipo_habitacion.nombre_invalido'));
  const camas = leerCamas(datos.camas);
  if (camas === null) return fallo(errorInventario('tipo_habitacion.camas_invalidas'));
  if (!entre(datos.capacidad, 1, MAXIMO_CAPACIDAD)) {
    return fallo(errorInventario('tipo_habitacion.capacidad_invalida'));
  }
  if (otros.some((t) => mismoNombre(t.nombre, nombre))) {
    return fallo(errorInventario('tipo_habitacion.nombre_repetido'));
  }
  return exito({
    nombre,
    capacidad: datos.capacidad,
    camas,
    amenidades: leerAmenidades(datos.amenidades),
  });
}

/** `repetido`: el mismo id con los mismos datos, un reintento que no crea otra vez. */
export function validarTipoNuevo(
  nuevo: TipoHabitacion,
  tipos: readonly TipoHabitacion[],
): Resultado<{ readonly tipo: TipoHabitacion; readonly repetido: boolean }, ErrorInventario> {
  const previo = tipos.find((t) => t.tipoId === nuevo.tipoId);
  const datos = validarDatos(
    nuevo,
    tipos.filter((t) => t !== previo),
  );
  if (!datos.ok) return datos;
  const tipo = { tipoId: nuevo.tipoId, ...datos.valor };
  if (previo) {
    return camposDistintos(previo, tipo).length === 0
      ? exito({ tipo: previo, repetido: true })
      : fallo(errorInventario('tipo_habitacion.id_en_uso'));
  }
  if (tipos.length >= MAXIMO_TIPOS) return fallo(errorInventario('tipo_habitacion.tope_alcanzado'));
  return exito({ tipo, repetido: false });
}

/** El tipo como queda y los campos que de verdad cambian (vacío si ninguno). */
export function validarCambiosTipo(
  tipo: TipoHabitacion,
  cambios: Partial<DatosTipo>,
  tipos: readonly TipoHabitacion[],
): Resultado<
  { readonly tipo: TipoHabitacion; readonly campos: readonly (keyof DatosTipo)[] },
  ErrorInventario
> {
  const datos = validarDatos(
    { ...tipo, ...cambios },
    tipos.filter((t) => t.tipoId !== tipo.tipoId),
  );
  if (!datos.ok) return datos;
  const final = { tipoId: tipo.tipoId, ...datos.valor };
  return exito({ tipo: final, campos: camposDistintos(tipo, final) });
}

export const validarEliminarTipo = (
  tipoId: string,
  { habitaciones }: Inventario,
): ErrorInventario | null =>
  habitaciones.some((h) => h.tipoId === tipoId)
    ? errorInventario('tipo_habitacion.con_habitaciones')
    : null;

function camposDistintos(a: DatosTipo, b: DatosTipo): readonly (keyof DatosTipo)[] {
  const iguales: Record<keyof DatosTipo, boolean> = {
    nombre: a.nombre === b.nombre,
    capacidad: a.capacidad === b.capacidad,
    camas: CLASES_CAMA.every((clase) => a.camas[clase] === b.camas[clase]),
    amenidades: AMENIDADES.every((x) => a.amenidades.includes(x) === b.amenidades.includes(x)),
  };
  return (Object.keys(iguales) as (keyof DatosTipo)[]).filter((campo) => !iguales[campo]);
}

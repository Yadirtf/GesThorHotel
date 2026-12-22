import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorInventario, errorInventario } from './errores-inventario';
import {
  type DatosHabitacion,
  type Habitacion,
  type Inventario,
  MAXIMO_HABITACIONES,
  MAXIMO_LOTE,
  type Piso,
} from './inventario';
import { leerNumeroHabitacion } from './numero-habitacion';
import { leerNombrePiso, validarPisoNuevo } from './politica-pisos';

/** Habitaciones iguales de un piso. Con `nombre`, el piso es nuevo y se crea en el mismo paso. */
export interface Lote {
  readonly tipoId: string;
  readonly piso: { readonly pisoId: string; readonly nombre?: string | undefined } | null;
  readonly habitaciones: readonly { readonly habitacionId: string; readonly numero: string }[];
}

export interface LoteValido {
  readonly pisoNuevo: Piso | null;
  readonly habitaciones: readonly Habitacion[];
  /** Ya estaban, con los mismos datos: un reintento que no crea nada. */
  readonly repetido: boolean;
}

/** Un lote entra completo o no entra. El reintento se reconoce antes de mirar repetidos y topes. */
export function validarLote(
  lote: Lote,
  actual: Inventario,
): Resultado<LoteValido, ErrorInventario> {
  const filas = lote.habitaciones;
  const ids = new Set(filas.map((f) => f.habitacionId));
  if (filas.length < 1 || filas.length > MAXIMO_LOTE || ids.size !== filas.length) {
    return fallo(errorInventario('habitacion.lote_invalido'));
  }
  const numeros = filas.map((f) => leerNumeroHabitacion(f.numero));
  const malos = posiciones(numeros, (n) => n === null);
  if (malos.length > 0) return fallo(errorInventario('habitacion.numero_invalido', malos));

  const nuevas = filas.map(({ habitacionId }, i): Habitacion => ({
    habitacionId,
    numero: numeros[i] ?? '',
    tipoId: lote.tipoId,
    pisoId: lote.piso?.pisoId ?? null,
    estado: 'activa',
  }));
  const previas = actual.habitaciones.filter((h) => ids.has(h.habitacionId));
  if (previas.length > 0) return reintento(nuevas, previas, lote.piso, actual.pisos);

  if (!actual.tipos.some((t) => t.tipoId === lote.tipoId)) {
    return fallo(errorInventario('habitacion.tipo_invalido'));
  }
  const piso = pisoDelLote(lote.piso, actual.pisos);
  if (!piso.ok) return piso;
  const usados = new Set(actual.habitaciones.map((h) => h.numero));
  const repetidos = posiciones(numeros, (n, i) => usados.has(n ?? '') || numeros.indexOf(n) !== i);
  if (repetidos.length > 0) return fallo(errorInventario('habitacion.numero_repetido', repetidos));
  if (actual.habitaciones.length + nuevas.length > MAXIMO_HABITACIONES) {
    return fallo(errorInventario('habitacion.tope_alcanzado'));
  }
  return exito({ pisoNuevo: piso.valor, habitaciones: nuevas, repetido: false });
}

/** Todas ya estaban con los mismos datos, y el piso que se pidió crear se llama igual. En el orden pedido. */
function reintento(
  nuevas: readonly Habitacion[],
  previas: readonly Habitacion[],
  piso: Lote['piso'],
  pisos: readonly Piso[],
): Resultado<LoteValido, ErrorInventario> {
  const creadas = nuevas.flatMap(
    (n) =>
      previas.find(
        (p) => p.habitacionId === n.habitacionId && camposDistintos(p, n).length === 0,
      ) ?? [],
  );
  const mismoPiso =
    piso?.nombre === undefined ||
    pisos.some((p) => p.pisoId === piso.pisoId && p.nombre === leerNombrePiso(piso.nombre ?? ''));
  return creadas.length === nuevas.length && mismoPiso
    ? exito({ pisoNuevo: null, habitaciones: creadas, repetido: true })
    : fallo(errorInventario('habitacion.id_en_uso'));
}

/** El piso que hay que crear, o null si ya existe o la sede no trabaja por pisos. */
function pisoDelLote(
  piso: Lote['piso'],
  pisos: readonly Piso[],
): Resultado<Piso | null, ErrorInventario> {
  if (piso === null) return exito(null);
  const existe = pisos.some((p) => p.pisoId === piso.pisoId);
  if (piso.nombre === undefined) {
    return existe ? exito(null) : fallo(errorInventario('habitacion.piso_invalido'));
  }
  if (existe) return fallo(errorInventario('piso.id_en_uso'));
  return validarPisoNuevo({ pisoId: piso.pisoId, nombre: piso.nombre }, pisos);
}

/** La habitación como queda y los campos que de verdad cambian. */
export function validarCambiosHabitacion(
  habitacion: Habitacion,
  cambios: Partial<DatosHabitacion>,
  actual: Inventario,
): Resultado<
  { readonly habitacion: Habitacion; readonly campos: readonly (keyof DatosHabitacion)[] },
  ErrorInventario
> {
  const numero =
    cambios.numero === undefined ? habitacion.numero : leerNumeroHabitacion(cambios.numero);
  if (numero === null) return fallo(errorInventario('habitacion.numero_invalido'));
  const final: Habitacion = { ...habitacion, ...cambios, numero };
  if (!actual.tipos.some((t) => t.tipoId === final.tipoId)) {
    return fallo(errorInventario('habitacion.tipo_invalido'));
  }
  if (final.pisoId !== null && !actual.pisos.some((p) => p.pisoId === final.pisoId)) {
    return fallo(errorInventario('habitacion.piso_invalido'));
  }
  const otras = actual.habitaciones.filter((h) => h.habitacionId !== habitacion.habitacionId);
  if (otras.some((h) => h.numero === numero)) {
    return fallo(errorInventario('habitacion.numero_repetido'));
  }
  return exito({ habitacion: final, campos: camposDistintos(habitacion, final) });
}

const camposDistintos = (
  a: DatosHabitacion,
  b: DatosHabitacion,
): readonly (keyof DatosHabitacion)[] =>
  (['numero', 'tipoId', 'pisoId'] as const).filter((campo) => a[campo] !== b[campo]);

const posiciones = <T>(lista: readonly T[], cumple: (valor: T, i: number) => boolean): number[] =>
  lista.flatMap((valor, i) => (cumple(valor, i) ? [i] : []));

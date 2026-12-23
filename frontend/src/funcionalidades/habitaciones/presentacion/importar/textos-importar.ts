import { enLista } from '../textos-inventario';
import type { ErrorImportacion, ErrorLectura } from '../../dominio/importacion';

interface Texto {
  readonly titulo: string;
  readonly detalle: string;
}

export const ERROR_LECTURA: Readonly<Record<ErrorLectura, Texto>> = {
  'no-es-excel': {
    titulo: 'Este archivo no es de Excel (.xlsx)',
    detalle: 'Si es .xls o .csv, ábrelo y guárdalo como Libro de Excel (.xlsx).',
  },
  ilegible: {
    titulo: 'No pudimos abrir el archivo',
    detalle: 'Si tiene contraseña, quítasela y vuelve a subirlo.',
  },
  'muy-grande': {
    titulo: 'El archivo es demasiado grande',
    detalle: 'Copia tus habitaciones en la plantilla y sube esa.',
  },
  'sin-columnas': {
    titulo: 'No encontramos las columnas Número y Tipo',
    detalle: 'Deben estar en la primera fila de la primera hoja, como en la plantilla.',
  },
  'sin-filas': {
    titulo: 'El archivo no tiene habitaciones',
    detalle: 'Escribe al menos una debajo de los títulos, en la primera hoja.',
  },
  'sin-conexion': {
    titulo: 'No hay conexión',
    detalle: 'Revisa tu internet y vuelve a intentarlo.',
  },
};

export const ERROR_ENVIO: Readonly<Record<ErrorImportacion['tipo'], Texto>> = {
  filas: {
    titulo: 'Algo cambió en la sede mientras revisabas',
    detalle: 'No se creó nada. Mira cómo quedó la lista y vuelve a intentarlo.',
  },
  'ya-existen': {
    titulo: 'Alguien creó estas habitaciones hace un momento',
    detalle: 'No hay nada por crear.',
  },
  'en-curso': {
    titulo: 'Ya se está creando otra lista en esta sede',
    detalle: 'Espera a que termine y vuelve a intentarlo. Tu archivo sigue aquí.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esa lista en esta sede',
    detalle: 'Mira en Habitaciones si ya están o sube el archivo otra vez.',
  },
  'sin-permiso': {
    titulo: 'Las habitaciones las organiza el administrador',
    detalle: 'Pídele que suba el archivo.',
  },
  'sin-conexion': {
    titulo: 'No hay conexión',
    detalle: 'Tu archivo sigue aquí. Revisa tu internet y vuelve a intentarlo.',
  },
  inesperado: {
    titulo: 'Algo salió mal de nuestro lado',
    detalle: 'Tu archivo sigue aquí. Vuelve a intentarlo en un momento.',
  },
};

/** «Doble, Suite y Familiar» o, si son muchos, los primeros y cuántos más. */
export const resumirTipos = (tipos: readonly string[]): string => conResto(tipos, 6);

/** «Ya existen y no se tocan: 101, 102, 103 y 6 más.» */
export const textoExistentes = (numeros: readonly string[]): string =>
  numeros.length === 1
    ? `La ${String(numeros[0])} ya existe y no se toca.`
    : `Ya existen y no se tocan: ${conResto(numeros, 4)}.`;

function conResto(cosas: readonly string[], maximo: number): string {
  const visibles = cosas.slice(0, maximo - 1);
  return enLista(
    cosas.length > maximo ? [...visibles, `${cosas.length - visibles.length} más`] : cosas,
  );
}

/** «fila 14», «filas 14, 15 y 16» o, si son muchas, «filas 14, 15, 16 y 6 más». */
export function textoFilas(filas: readonly number[]): string {
  if (filas.length === 1) return `fila ${String(filas[0])}`;
  const seguidas = filas.every((fila, i) => i === 0 || fila === (filas[i - 1] ?? 0) + 1);
  if (seguidas && filas.length > 2) return `filas ${String(filas[0])} a ${String(filas.at(-1))}`;
  const [aLaVista, resto] = [filas.slice(0, 4), filas.length - 4];
  const cosas = resto > 0 ? [...aLaVista, `${resto} más`] : aLaVista;
  return `filas ${new Intl.ListFormat('es-CO').format(cosas.map(String))}`;
}

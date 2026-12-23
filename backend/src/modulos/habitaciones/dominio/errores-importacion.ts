import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import { errorInventario } from './errores-inventario';
import { MAXIMO_HABITACIONES, MAXIMO_PISOS } from './inventario';

/** Por qué una fila, o el archivo entero, no se puede crear. */
const MENSAJES_FALLO = {
  'habitacion.numero_invalido': errorInventario('habitacion.numero_invalido').mensaje,
  'piso.nombre_invalido': errorInventario('piso.nombre_invalido').mensaje,
  'importacion.numero_duplicado': 'Este número está en más de una fila',
  'importacion.tipo_desconocido': 'Ese tipo de habitación no existe en esta sede',
  'habitacion.tope_alcanzado': `Una sede puede tener hasta ${MAXIMO_HABITACIONES} habitaciones`,
  'piso.tope_alcanzado': `Una sede puede tener hasta ${MAXIMO_PISOS} pisos`,
  'importacion.nombres_parecidos':
    'Hay nombres que solo cambian en mayúsculas o tildes. Escríbelos igual en todas las filas',
  'importacion.vencida': 'No se pudo procesar a tiempo. Vuelve a subir el archivo',
} as const;
export type CodigoFallo = keyof typeof MENSAJES_FALLO;
export const CODIGOS_FALLO = Object.keys(MENSAJES_FALLO) as readonly CodigoFallo[];
export const mensajeDeFallo = (codigo: CodigoFallo): string => MENSAJES_FALLO[codigo];

export const CAMPOS_FILA = ['numero', 'tipo', 'piso'] as const;
export interface Fallo {
  /** Posición en lo que se envió, desde 0; null si el problema es de todo el archivo. */
  readonly fila: number | null;
  readonly campo: (typeof CAMPOS_FILA)[number] | null;
  readonly codigo: CodigoFallo;
  /** Lo que decía la celda, para reconocerla aunque ya no se tenga el archivo a mano. */
  readonly valor: string | null;
}

const MENSAJES = {
  'importacion.filas_invalidas': 'Revisa las filas marcadas. Todavía no se creó nada',
  'importacion.nada_por_crear': 'Todas esas habitaciones ya existen en esta sede',
  'importacion.en_curso': 'Ya se está creando otra lista de habitaciones. Espera a que termine',
  'importacion.id_en_uso':
    'Esta lista ya se envió con otras habitaciones. Vuelve a subir el archivo',
  'importacion.inventario_choca': 'No se pudo crear por un nombre repetido en la sede',
  'importacion.no_encontrada': 'Esa carga de habitaciones no existe en esta sede',
} as const;
export type CodigoErrorImportacion = keyof typeof MENSAJES;

export interface ErrorImportacion extends ErrorDominio<CodigoErrorImportacion> {
  readonly fallos?: readonly Fallo[];
}
export const errorImportacion = (
  codigo: CodigoErrorImportacion,
  fallos?: readonly Fallo[],
): ErrorImportacion => ({
  ...errorDominio(codigo, MENSAJES[codigo]),
  ...(fallos ? { fallos } : {}),
});

import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type CodigoErrorInventario,
  type ErrorInventario,
  errorInventario,
} from '../dominio/errores-inventario';

const INVALIDOS = /_invalid[oa]s?$/;
const INEXISTENTES = /\.no_encontrad[oa]$/;

const estadoDe = (codigo: CodigoErrorInventario): HttpStatus => {
  if (INVALIDOS.test(codigo)) return HttpStatus.BAD_REQUEST;
  if (codigo === 'habitacion.estado_sin_permiso') return HttpStatus.FORBIDDEN;
  return INEXISTENTES.test(codigo) ? HttpStatus.NOT_FOUND : HttpStatus.CONFLICT;
};

/** Campo del cuerpo que se marca. Los de una habitación del lote llevan su posición. */
const CAMPOS: Partial<Readonly<Record<CodigoErrorInventario, string>>> = {
  'piso.nombre_invalido': 'nombre',
  'piso.nombre_repetido': 'nombre',
  'tipo_habitacion.nombre_invalido': 'nombre',
  'tipo_habitacion.nombre_repetido': 'nombre',
  'tipo_habitacion.capacidad_invalida': 'capacidad',
  'tipo_habitacion.camas_invalidas': 'camas',
  'habitacion.numero_invalido': 'numero',
  'habitacion.numero_repetido': 'numero',
  'habitacion.tipo_invalido': 'tipoId',
  'habitacion.piso_invalido': 'pisoId',
};

/** En el lote el piso va anidado: `piso.nombre`, no `nombre`. */
export const CAMPOS_DEL_LOTE: typeof CAMPOS = {
  ...CAMPOS,
  'piso.nombre_invalido': 'piso.nombre',
  'piso.nombre_repetido': 'piso.nombre',
  'habitacion.piso_invalido': 'piso.pisoId',
};

export function excepcionDeInventario(
  error: ErrorInventario,
  camposDe: typeof CAMPOS = CAMPOS,
): ExcepcionPublica {
  const campo = camposDe[error.codigo];
  const rutas = error.filas?.map((i) => `habitaciones.${i}.${campo ?? 'numero'}`) ?? [];
  const marcados = rutas.length > 0 ? rutas : campo ? [campo] : [];
  return new ExcepcionPublica(estadoDe(error.codigo), error.mensaje, {
    codigo: error.codigo,
    ...(marcados.length > 0
      ? { campos: Object.fromEntries(marcados.map((ruta) => [ruta, error.mensaje])) }
      : {}),
  });
}

export function valorDe<T>(
  resultado: Resultado<T, ErrorInventario>,
  camposDe: typeof CAMPOS = CAMPOS,
): T {
  if (!resultado.ok) throw excepcionDeInventario(resultado.error, camposDe);
  return resultado.valor;
}

/** Un id de la ruta que no es uuid responde lo mismo que uno ajeno. */
export const inexistente = (codigo: CodigoErrorInventario) => (): ExcepcionPublica =>
  excepcionDeInventario(errorInventario(codigo));

export const respuestaError = (description: string) => ({
  description,
  standardSchema: esquemaErrorApi,
});

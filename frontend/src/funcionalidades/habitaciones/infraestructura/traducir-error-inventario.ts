import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorInventario } from '../dominio/inventario';

/** Campos de los formularios y posiciones de un lote: nada más de lo que mande la API llega a la pantalla. */
const CAMPO =
  /^(?:nombre|capacidad|camas|amenidades|numero|tipoId|pisoId|piso\.(?:nombre|pisoId)|habitaciones\.\d{1,2}\.numero)$/;
/** Códigos del inventario: su mensaje ya está escrito para quien usa la app. */
const PROPIO = /^(?:habitacion|piso|tipo_habitacion)\./;

export function traducirErrorInventario(error: ErrorHttp): ErrorInventario {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const cuerpo = analisis.success ? analisis.data : null;
  const campos = Object.entries(cuerpo?.campos ?? {}).filter(([campo]) => CAMPO.test(campo));
  if (campos.length > 0) return { tipo: 'datos', campos: Object.fromEntries(campos) };
  if (error.estado === 404) return { tipo: 'no-encontrado' };
  if (cuerpo && PROPIO.test(cuerpo.codigo ?? '')) {
    return { tipo: 'rechazado', mensaje: cuerpo.mensaje };
  }
  return { tipo: error.estado === 403 ? 'sin-permiso' : 'inesperado' };
}

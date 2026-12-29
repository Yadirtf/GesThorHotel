import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorVer } from '../dominio/estado-de-cuenta';
import type { ErrorAnotar } from '../dominio/pago-de-empresa';

const POR_ESTADO: Readonly<Record<number, ErrorVer>> = {
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};
const POR_CODIGO: Readonly<Record<string, ErrorAnotar>> = {
  'folio.deuda_cambio': 'deuda-cambio',
  'folio.pago_mayor_a_la_deuda': 'pago-mayor',
  'folio.retencion_excesiva': 'retencion-excesiva',
  'folio.caja_cerrada': 'caja-cerrada',
  'folio.id_en_uso': 'id-en-uso',
  'folio.ya_anulado': 'ya-anulado',
  'folio.es_anulacion': 'ya-anulado',
  'folio.anular_propio': 'anular-propio',
  'folio.pago_de_archivada': 'empresa-archivada',
  'folio.empresa_archivada': 'empresa-archivada',
  'folio.sede_inactiva': 'sede-inactiva',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};

export function alVer(error: ErrorHttp): ErrorVer {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  return (error.tipo === 'respuesta' && POR_ESTADO[error.estado]) || 'inesperado';
}

/** La API respondió que no, aunque no se reconozca por qué: no guardó nada, y no se deja en duda. */
export function alAnotar(error: ErrorHttp): ErrorAnotar {
  if (error.tipo !== 'respuesta') return alVer(error);
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const conocido = cuerpo.success ? POR_CODIGO[cuerpo.data.codigo ?? ''] : undefined;
  if (conocido) return conocido;
  if (error.estado === 400) return 'datos';
  return error.estado === 409 ? 'rechazado' : alVer(error);
}

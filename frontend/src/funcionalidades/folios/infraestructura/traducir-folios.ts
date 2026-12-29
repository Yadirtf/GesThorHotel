import { exito, fallo, type Resultado } from '@gesthor/dominio';

import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorAnotar, ErrorVer } from '../dominio/folio';
import { DatoIlegible } from './leer-datos';

const POR_ESTADO: Readonly<Record<number, ErrorVer>> = {
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};
const POR_CODIGO: Readonly<Record<string, ErrorAnotar>> = {
  'folio.saldo_cambio': 'saldo-cambio',
  'folio.pago_mayor_al_saldo': 'pago-mayor',
  'folio.a_favor_cambio': 'a-favor-cambio',
  'folio.devolucion_mayor_a_favor': 'devolucion-mayor',
  'folio.no_admite_consumos': 'no-admite-consumos',
  'folio.id_en_uso': 'id-en-uso',
  'folio.aun_puede_cambiar': 'aun-puede-cambiar',
  'folio.sin_empresa': 'sin-empresa',
  'folio.empresa_distinta': 'empresa-distinta',
  'folio.empresa_archivada': 'empresa-archivada',
  'folio.empresa_sin_credito': 'empresa-sin-credito',
  'folio.cupo_excedido': 'cupo-excedido',
  'folio.nada_por_pasar': 'nada-por-pasar',
  'folio.traslado_pagado': 'traslado-pagado',
  'folio.deshacer_traslado': 'deshacer-traslado',
  'folio.lleno': 'llena',
  'folio.ya_anulado': 'ya-anulado',
  'folio.reparto_tope': 'reparto-tope',
  'folio.reparto_cambio': 'reparto-cambio',
  'folio.reparto_deja_a_favor': 'reparto-a-favor',
  'folio.movimiento_no_encontrado': 'no-encontrada',
  'folio.anular_pide_autorizacion': 'pide-autorizacion',
  'folio.devolver_pide_autorizacion': 'pide-autorizacion',
  'folio.es_anulacion': 'ya-anulado',
  'folio.caja_cerrada': 'caja-cerrada',
  'folio.anular_propio': 'anular-propio',
  'cuenta.requiere_contrasena': 'pide-contrasena',
  'folio.estadia_cerrada': 'estadia-cerrada',
  'salida.sin_llegada': 'salida-sin-llegada',
  'salida.antes_de_tiempo': 'salida-otro-dia',
  'salida.saldo_pendiente': 'salida-debe',
  'salida.saldo_a_favor': 'salida-a-favor',
  'salida.ya_registrada': 'salida-ya-hecha',
  'salida.deshecha': 'salida-deshecha',
  'salida.nada_por_quitar': 'salida-nada-por-quitar',
  'salida.cambio_la_cuenta': 'salida-cambio',
  'salida.id_en_uso': 'salida-id-en-uso',
  'salida.no_registrada': 'salida-no-esta',
  'salida.plazo_para_deshacer': 'salida-plazo',
  'salida.habitacion_ocupada': 'salida-habitacion-ocupada',
};

export function alVer(error: ErrorHttp): ErrorVer {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  return (error.tipo === 'respuesta' && POR_ESTADO[error.estado]) || 'inesperado';
}

/** Lo que no se reconoce queda como inesperado: la app dirá que no sabe si quedó. */
export function alAnotar(error: ErrorHttp): ErrorAnotar {
  if (error.tipo !== 'respuesta') return alVer(error);
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const conocido = cuerpo.success ? POR_CODIGO[cuerpo.data.codigo ?? ''] : undefined;
  return conocido ?? (error.estado === 400 ? 'datos' : alVer(error));
}

/** De la respuesta HTTP al dominio, con el error en los términos de quien pregunta. */
export const leer = async <Crudo, Leido, E>(
  respuesta: Promise<Resultado<Crudo, ErrorHttp>>,
  aDominio: (crudo: Crudo) => Leido,
  traducir: (error: ErrorHttp) => E,
): Promise<Resultado<Leido, E>> => {
  const r = await respuesta;
  if (!r.ok) return fallo(traducir(r.error));
  try {
    return exito(aDominio(r.valor));
  } catch (error) {
    if (error instanceof DatoIlegible) return fallo(traducir({ tipo: 'formato' }));
    throw error;
  }
};

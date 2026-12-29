import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorFolio, ErrorFolio } from '../dominio/errores-folio';

const { BAD_REQUEST, CONFLICT, FORBIDDEN, NOT_FOUND } = HttpStatus;

/** Estado HTTP y campo que se marca. */
const RESPUESTAS: Readonly<Record<CodigoErrorFolio, readonly [HttpStatus, campo?: string]>> = {
  'folio.reserva_no_encontrada': [NOT_FOUND],
  'folio.concepto_invalido': [BAD_REQUEST, 'concepto'],
  'folio.monto_invalido': [BAD_REQUEST, 'monto'],
  'folio.no_admite_consumos': [CONFLICT],
  'folio.saldo_cambio': [CONFLICT],
  'folio.pago_mayor_al_saldo': [CONFLICT, 'monto'],
  'folio.a_favor_cambio': [CONFLICT],
  'folio.devolucion_mayor_a_favor': [CONFLICT, 'monto'],
  'folio.devolver_pide_autorizacion': [FORBIDDEN],
  'folio.id_en_uso': [CONFLICT],
  'folio.movimiento_no_encontrado': [NOT_FOUND],
  'folio.es_anulacion': [CONFLICT],
  'folio.ya_anulado': [CONFLICT],
  'folio.anular_pide_autorizacion': [FORBIDDEN],
  'folio.reparto_invalido': [BAD_REQUEST, 'cargos'],
  'folio.reparto_cambio': [CONFLICT],
  'folio.reparto_deja_a_favor': [CONFLICT],
  'folio.reparto_tope': [CONFLICT],
  'folio.caja_cerrada': [CONFLICT],
  'folio.anular_propio': [FORBIDDEN],
  'folio.aun_puede_cambiar': [CONFLICT],
  'folio.sin_empresa': [FORBIDDEN],
  'folio.empresa_distinta': [CONFLICT],
  'folio.empresa_no_encontrada': [NOT_FOUND],
  'folio.empresa_archivada': [CONFLICT],
  'folio.empresa_sin_credito': [CONFLICT],
  'folio.cupo_excedido': [CONFLICT],
  'folio.nada_por_pasar': [CONFLICT],
  'folio.traslado_no_encontrado': [NOT_FOUND],
  'folio.deshacer_traslado': [CONFLICT],
  'folio.traslado_pagado': [CONFLICT],
  'folio.deuda_cambio': [CONFLICT],
  'folio.pago_mayor_a_la_deuda': [CONFLICT, 'monto'],
  'folio.retencion_excesiva': [CONFLICT, 'monto'],
  'folio.pago_no_encontrado': [NOT_FOUND],
  'folio.pago_de_archivada': [CONFLICT],
  'folio.sede_inactiva': [CONFLICT],
  'folio.motivo_invalido': [BAD_REQUEST, 'motivo'],
  'folio.lleno': [CONFLICT],
  'folio.estadia_cerrada': [CONFLICT],
  'salida.sin_llegada': [CONFLICT],
  'salida.antes_de_tiempo': [CONFLICT],
  'salida.nada_por_quitar': [CONFLICT],
  'salida.cambio_la_cuenta': [CONFLICT],
  'salida.saldo_pendiente': [CONFLICT],
  'salida.saldo_a_favor': [CONFLICT],
  'salida.ya_registrada': [CONFLICT],
  'salida.deshecha': [CONFLICT],
  'salida.id_en_uso': [CONFLICT],
  'salida.no_registrada': [CONFLICT],
  'salida.plazo_para_deshacer': [CONFLICT],
  'salida.habitacion_ocupada': [CONFLICT],
};

export function valorDe<T>(resultado: Resultado<T, ErrorFolio>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  const [estado, campo] = RESPUESTAS[codigo];
  throw new ExcepcionPublica(estado, mensaje, {
    codigo,
    ...(campo ? { campos: { [campo]: mensaje } } : {}),
  });
}

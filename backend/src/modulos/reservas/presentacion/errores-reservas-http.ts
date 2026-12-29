import type { ErrorDominio, Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorReserva } from '../dominio/errores-reserva';

/** Estado HTTP y campos que se marcan. */
const RESPUESTAS: Readonly<
  Record<CodigoErrorReserva, { readonly estado: HttpStatus; readonly campos: readonly string[] }>
> = {
  'disponibilidad.fechas_invalidas': {
    estado: HttpStatus.BAD_REQUEST,
    campos: ['entrada', 'salida'],
  },
  'disponibilidad.entrada_pasada': { estado: HttpStatus.BAD_REQUEST, campos: ['entrada'] },
  'disponibilidad.muy_lejana': { estado: HttpStatus.BAD_REQUEST, campos: ['entrada'] },
  'disponibilidad.agotada': { estado: HttpStatus.CONFLICT, campos: [] },
  'estadia.fechas_invalidas': { estado: HttpStatus.BAD_REQUEST, campos: ['entrada', 'salida'] },
  'estadia.muy_larga': { estado: HttpStatus.BAD_REQUEST, campos: ['salida'] },
  'estadia.personas_invalidas': { estado: HttpStatus.BAD_REQUEST, campos: ['personas'] },
  'estadia.no_caben': { estado: HttpStatus.BAD_REQUEST, campos: ['personas'] },
  'estadia.sin_precio': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.precio_cambio': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.plan_no_disponible': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.estancia_minima': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.habitacion_ocupada': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.id_en_uso': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.huesped_no_disponible': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.compania_no_disponible': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.huesped_no_cubre_compania': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.huesped_no_encontrado': { estado: HttpStatus.NOT_FOUND, campos: [] },
  'reserva.historial_bloqueado': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.sede_inactiva': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.no_encontrada': { estado: HttpStatus.NOT_FOUND, campos: [] },
  'reserva.ya_cancelada': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.penalidad_cambio': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.cambio_entretanto': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.no_se_puede_mover': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.ya_llego': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.sin_llegada': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.sale_hoy': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.ya_salio': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.ya_termino': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.quitar_noches_cuesta': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.plan_archivado': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.habitacion_no_disponible': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.habitacion_fuera_de_servicio': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.no_caben_en_habitacion': { estado: HttpStatus.CONFLICT, campos: [] },
  'reserva.no_se_puede_cancelar': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.entrada_no_es_hoy': { estado: HttpStatus.BAD_REQUEST, campos: ['entrada'] },
  'llegada.aun_no_es_el_dia': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.fuera_de_fechas': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.habitacion_no_lista': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.ya_registrada': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.deshecha': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.id_en_uso': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.saldo_trasladado': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.con_noches_quitadas': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.no_registrada': { estado: HttpStatus.CONFLICT, campos: [] },
  'llegada.plazo_para_deshacer': { estado: HttpStatus.CONFLICT, campos: [] },
  'firma.trazo_vacio': { estado: HttpStatus.BAD_REQUEST, campos: [] },
  'firma.trazo_invalido': { estado: HttpStatus.BAD_REQUEST, campos: [] },
  'firma.nombre_invalido': { estado: HttpStatus.BAD_REQUEST, campos: [] },
  'firma.no_encontrada': { estado: HttpStatus.NOT_FOUND, campos: [] },
  'firma.falta_huesped': { estado: HttpStatus.CONFLICT, campos: [] },
  'firma.sin_autorizacion': { estado: HttpStatus.CONFLICT, campos: [] },
  'firma.texto_no_la_cubre': { estado: HttpStatus.CONFLICT, campos: [] },
  'firma.hoja_cambio': { estado: HttpStatus.CONFLICT, campos: [] },
  'firma.ya_registrada': { estado: HttpStatus.CONFLICT, campos: [] },
  'firma.no_disponible': { estado: HttpStatus.SERVICE_UNAVAILABLE, campos: [] },
  'grupo.no_encontrado': { estado: HttpStatus.NOT_FOUND, campos: [] },
  'grupo.id_en_uso': { estado: HttpStatus.CONFLICT, campos: [] },
  'grupo.compania_archivada': { estado: HttpStatus.CONFLICT, campos: [] },
  'grupo.tope_alcanzado': { estado: HttpStatus.CONFLICT, campos: [] },
  'bloqueo.no_encontrado': { estado: HttpStatus.NOT_FOUND, campos: [] },
  'bloqueo.id_en_uso': { estado: HttpStatus.CONFLICT, campos: [] },
  'bloqueo.ya_liberado': { estado: HttpStatus.CONFLICT, campos: [] },
  'bloqueo.cambio_entretanto': { estado: HttpStatus.CONFLICT, campos: [] },
  'bloqueo.muy_largo': { estado: HttpStatus.BAD_REQUEST, campos: ['salida'] },
  'bloqueo.plazo_invalido': { estado: HttpStatus.BAD_REQUEST, campos: ['hasta'] },
  'bloqueo.tope_del_grupo': { estado: HttpStatus.CONFLICT, campos: [] },
  'bloqueo.tope_de_la_sede': { estado: HttpStatus.CONFLICT, campos: [] },
  'grupo.sin_cupo': { estado: HttpStatus.CONFLICT, campos: [] },
};

export function valorDe<T>(resultado: Resultado<T, ErrorDominio<CodigoErrorReserva>>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  const { estado, campos } = RESPUESTAS[codigo];
  throw new ExcepcionPublica(estado, mensaje, {
    codigo,
    ...(campos.length > 0
      ? { campos: Object.fromEntries(campos.map((campo) => [campo, mensaje])) }
      : {}),
  });
}

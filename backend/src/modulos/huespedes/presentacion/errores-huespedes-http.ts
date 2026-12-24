import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type CodigoErrorHuespedes,
  type ErrorHuespedes,
  errorHuespedes,
} from '../dominio/errores-huespedes';

const { BAD_REQUEST, CONFLICT, NOT_FOUND, SERVICE_UNAVAILABLE } = HttpStatus;

/** Estado HTTP y campos del cuerpo que se marcan. */
const RESPUESTAS: Readonly<Record<CodigoErrorHuespedes, readonly [HttpStatus, ...string[]]>> = {
  'huesped.nombres_invalidos': [BAD_REQUEST, 'nombres'],
  'huesped.apellidos_invalidos': [BAD_REQUEST, 'apellidos'],
  'huesped.telefono_invalido': [BAD_REQUEST, 'telefono'],
  'huesped.documento_invalido': [BAD_REQUEST, 'documento.numero'],
  'huesped.sin_identificar': [BAD_REQUEST, 'documento.numero'],
  'huesped.busqueda_invalida': [BAD_REQUEST, 'texto'],
  'huesped.nombre_invalido': [BAD_REQUEST, 'nombre'],
  'huesped.no_encontrado': [NOT_FOUND],
  'huesped.sin_documento': [NOT_FOUND],
  'huesped.documento_en_uso': [CONFLICT, 'documento.numero'],
  'huesped.id_en_uso': [CONFLICT],
  'huesped.version_vieja': [CONFLICT],
  'huesped.sin_autorizacion': [CONFLICT],
  'huesped.compania_no_encontrada': [NOT_FOUND],
  'huesped.compania_archivada': [CONFLICT],
  'huesped.registro_cerrado': [SERVICE_UNAVAILABLE],
  'huesped.cifrado_no_disponible': [SERVICE_UNAVAILABLE],
  'autorizacion.sin_contacto': [CONFLICT],
  'autorizacion.version_vieja': [CONFLICT],
  'autorizacion.cambio_reciente': [CONFLICT],
  'autorizacion.no_cubre_compania': [CONFLICT],
  'autorizacion.falta_telefono': [BAD_REQUEST, 'telefono'],
  'contacto.correo_invalido': [BAD_REQUEST, 'correo'],
  'contacto.telefono_invalido': [BAD_REQUEST, 'telefono'],
  'contacto.cambio_reciente': [CONFLICT],
};

function excepcionDe({ codigo, mensaje }: ErrorHuespedes): ExcepcionPublica {
  const [estado, ...campos] = RESPUESTAS[codigo];
  return new ExcepcionPublica(estado, mensaje, {
    codigo,
    ...(campos.length > 0
      ? { campos: Object.fromEntries(campos.map((campo) => [campo, mensaje])) }
      : {}),
  });
}

export function valorDe<T>(resultado: Resultado<T, ErrorHuespedes>): T {
  if (!resultado.ok) throw excepcionDe(resultado.error);
  return resultado.valor;
}

/** Un id de la ruta que no es uuid responde lo mismo que uno ajeno. */
export const huespedInexistente = (): ExcepcionPublica =>
  excepcionDe(errorHuespedes('huesped.no_encontrado'));

export const respuestaError = (description: string) => ({
  description,
  standardSchema: esquemaErrorApi,
});

import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type {
  CodigoErrorDisponibilidad,
  ErrorDisponibilidad,
} from '../dominio/errores-disponibilidad';

/** Estado HTTP y campos que se marcan. */
const RESPUESTAS: Readonly<
  Record<
    CodigoErrorDisponibilidad,
    { readonly estado: HttpStatus; readonly campos: readonly string[] }
  >
> = {
  'disponibilidad.fechas_invalidas': {
    estado: HttpStatus.BAD_REQUEST,
    campos: ['entrada', 'salida'],
  },
  'disponibilidad.entrada_pasada': { estado: HttpStatus.BAD_REQUEST, campos: ['entrada'] },
  'disponibilidad.muy_lejana': { estado: HttpStatus.BAD_REQUEST, campos: ['entrada'] },
  'disponibilidad.agotada': { estado: HttpStatus.CONFLICT, campos: [] },
  'estadia.id_en_uso': { estado: HttpStatus.CONFLICT, campos: [] },
};

export function valorDe<T>(resultado: Resultado<T, ErrorDisponibilidad>): T {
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

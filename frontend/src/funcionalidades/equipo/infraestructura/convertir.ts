import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ErrorEquipo } from '../dominio/equipo';
import { traducirErrorEquipo } from './traducir-error-equipo';

/** La respuesta del cliente HTTP, ya en términos del equipo. */
export function convertir<T, U>(
  respuesta: Resultado<T, ErrorHttp>,
  transformar: (valor: T) => U,
): Resultado<U, ErrorEquipo> {
  return respuesta.ok
    ? exito(transformar(respuesta.valor))
    : fallo(traducirErrorEquipo(respuesta.error));
}

export const nada = (): void => undefined;

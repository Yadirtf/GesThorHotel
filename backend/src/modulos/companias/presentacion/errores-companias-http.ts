import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type CodigoErrorCompanias,
  type ErrorCompanias,
  errorCompanias,
} from '../dominio/errores-companias';

const { BAD_REQUEST, CONFLICT, FORBIDDEN, NOT_FOUND } = HttpStatus;

/** Estado HTTP y campos del cuerpo que se marcan. */
const RESPUESTAS: Readonly<
  Record<CodigoErrorCompanias, { readonly estado: HttpStatus; readonly campos?: readonly string[] }>
> = {
  'compania.nit_invalido': { estado: BAD_REQUEST, campos: ['nit'] },
  'compania.nit_digito': { estado: BAD_REQUEST, campos: ['nit'] },
  'compania.razon_social_invalida': { estado: BAD_REQUEST, campos: ['razonSocial'] },
  'compania.correo_invalido': { estado: BAD_REQUEST, campos: ['correo'] },
  'compania.telefono_invalido': { estado: BAD_REQUEST, campos: ['telefono'] },
  'compania.sin_contacto': { estado: BAD_REQUEST, campos: ['correo'] },
  'compania.plazo_invalido': { estado: BAD_REQUEST, campos: ['credito.plazoDias'] },
  'compania.cupo_invalido': { estado: BAD_REQUEST, campos: ['credito.cupo'] },
  'compania.no_encontrada': { estado: NOT_FOUND },
  'compania.nit_en_uso': { estado: CONFLICT, campos: ['nit'] },
  'compania.nit_archivada': { estado: CONFLICT, campos: ['nit'] },
  'compania.id_en_uso': { estado: CONFLICT },
  'compania.tope_alcanzado': { estado: CONFLICT },
  'compania.version_vieja': { estado: CONFLICT },
  'compania.con_saldo': { estado: CONFLICT },
  'compania.credito_solo_dueno': { estado: FORBIDDEN },
  'compania.archivada': { estado: CONFLICT },
};

function excepcionDe({ codigo, mensaje }: ErrorCompanias): ExcepcionPublica {
  const { estado, campos } = RESPUESTAS[codigo];
  return new ExcepcionPublica(estado, mensaje, {
    codigo,
    ...(campos ? { campos: Object.fromEntries(campos.map((ruta) => [ruta, mensaje])) } : {}),
  });
}

export function valorDe<T>(resultado: Resultado<T, ErrorCompanias>): T {
  if (!resultado.ok) throw excepcionDe(resultado.error);
  return resultado.valor;
}

/** Un id de la ruta que no es uuid responde lo mismo que uno ajeno. */
export const companiaInexistente = (): ExcepcionPublica =>
  excepcionDe(errorCompanias('compania.no_encontrada'));

export const respuestaError = (description: string) => ({
  description,
  standardSchema: esquemaErrorApi,
});

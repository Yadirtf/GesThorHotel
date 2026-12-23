import type { Resultado } from '@gesthor/dominio';
import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { CodigoErrorOferta, ErrorOferta } from '../dominio/errores-oferta';

const ESTADOS: Readonly<Record<CodigoErrorOferta, HttpStatus>> = {
  'oferta.invalida': HttpStatus.BAD_REQUEST,
  'oferta.borrador_cambio': HttpStatus.CONFLICT,
  'oferta.borrador_desactualizado': HttpStatus.CONFLICT,
  'oferta.sin_planes': HttpStatus.CONFLICT,
  'oferta.ninguno_disponible': HttpStatus.CONFLICT,
  'oferta.recomendado_en_camino': HttpStatus.CONFLICT,
  'oferta.sin_publicar': HttpStatus.NOT_FOUND,
  'consola.solo_operador': HttpStatus.FORBIDDEN,
};

export function valorDe<T>(resultado: Resultado<T, ErrorOferta>): T {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje, problemas } = resultado.error;
  throw new ExcepcionPublica(ESTADOS[codigo], mensaje, {
    codigo,
    ...(problemas
      ? { campos: Object.fromEntries(problemas.map((p) => [p.campo, p.mensaje])) }
      : {}),
  });
}

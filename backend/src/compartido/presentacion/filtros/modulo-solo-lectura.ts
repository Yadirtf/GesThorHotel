import { HttpStatus } from '@nestjs/common';
import type { AccesoDePeticion } from '../../dominio/acceso';
import { ExcepcionPublica } from './excepcion-publica';

/** read_only_sql_transaction: PostgreSQL rechazó una escritura en una transacción READ ONLY. */
const SOLO_LECTURA_PG = '25006';

/** La misma respuesta la dé la guarda de módulos o la base (ADR-0011). */
export const moduloEnSoloLectura = (): ExcepcionPublica =>
  new ExcepcionPublica(
    HttpStatus.FORBIDDEN,
    'Este módulo está apagado en la sede: puedes consultar tus datos, pero no cambiarlos',
    { codigo: 'modulo.solo_lectura' },
  );

/**
 * Una ruta de lectura que intenta escribir con el módulo apagado. Solo cuenta si la guarda dejó la petición en
 * solo lectura, y no porque mire soporte (ADR-0044): en cualquier otro caso es una falla nuestra y sigue siendo un 500 reportado.
 */
export function esEscrituraEnSoloLectura(error: unknown, peticion: object | undefined): boolean {
  const acceso = (peticion as { acceso?: AccesoDePeticion } | undefined)?.acceso;
  if (acceso?.soloLectura !== true || acceso.rol === 'soporte') return false;
  const { code, cause } = (error ?? {}) as { code?: unknown; cause?: { code?: unknown } };
  return code === SOLO_LECTURA_PG || cause?.code === SOLO_LECTURA_PG;
}

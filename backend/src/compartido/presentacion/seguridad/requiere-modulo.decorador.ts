import { SetMetadata } from '@nestjs/common';
import { CODIGO_NUCLEO, CODIGOS_RETIRADOS, type CodigoModulo, VERSIONES } from '@gesthor/catalogo';

/**
 * Módulo que una ruta exige además del de su permiso (ADR-0011). Va siempre junto a @Requiere: en una ruta
 * pública, de borde o @SoloSesion no hay sede y la guarda la rechaza.
 */
export const RUTA_MODULO = Symbol('RutaModulo');
export const RUTA_EN_SOLO_LECTURA = Symbol('RutaEnSoloLectura');

/** Un código que no existe, retirado o el núcleo es un error de programación: la API no arranca. */
export function RequiereModulo(codigo: CodigoModulo): MethodDecorator & ClassDecorator {
  const existe = VERSIONES.some((catalogo) => catalogo.buscar(codigo) !== undefined);
  if (!existe || codigo === CODIGO_NUCLEO || CODIGOS_RETIRADOS.includes(codigo)) {
    throw new Error(`@RequiereModulo con un módulo que no se puede exigir: ${codigo}`);
  }
  return SetMetadata(RUTA_MODULO, codigo);
}

/**
 * Ruta que no es GET pero solo lee (p. ej. exportar por POST): pasa con el módulo apagado. Su transacción se abre
 * en solo lectura, así que no puede escribir nada, tampoco eventos en el outbox.
 */
export const PermitidoEnSoloLectura = (): MethodDecorator =>
  SetMetadata(RUTA_EN_SOLO_LECTURA, true);

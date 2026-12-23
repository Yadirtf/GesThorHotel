import { CATALOGO_VIGENTE, leerOferta, type Oferta } from '@gesthor/catalogo';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

/** `sin-publicar` no es una falla: todavía no hay precios que mostrar. */
export type ErrorOferta = 'sin-publicar' | 'sin-conexion' | 'inesperado';

export type RespuestaOferta = Promise<Resultado<Oferta, ErrorOferta>>;

/** Una pestaña vieja puede no conocer un módulo nuevo: mejor decir que falló que dar un precio incompleto. */
export function interpretarOferta(recibida: unknown): Resultado<Oferta, ErrorOferta> {
  const oferta = leerOferta(CATALOGO_VIGENTE, recibida);
  return oferta.ok ? exito(oferta.valor) : fallo('inesperado');
}

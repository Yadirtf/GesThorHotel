import { CATALOGO_VIGENTE, leerOferta, type Oferta, type OfertaEscrita } from '@gesthor/catalogo';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

/** `sin-publicar` no es una falla: todavía no hay precios que mostrar. */
export type ErrorOferta = 'sin-publicar' | 'sin-conexion' | 'inesperado';

/** Lo que se vende hoy, con el número de su publicación: con él se pide pagar justo lo que se vio. */
export interface OfertaVigente extends Oferta {
  readonly numero: number;
}

export type RespuestaOferta = Promise<Resultado<OfertaVigente, ErrorOferta>>;

/** Una pestaña vieja puede no conocer un módulo nuevo: mejor decir que falló que dar un precio incompleto. */
export function interpretarOferta(
  recibida: OfertaEscrita & { readonly numero: number },
): Resultado<OfertaVigente, ErrorOferta> {
  const oferta = leerOferta(CATALOGO_VIGENTE, recibida);
  return oferta.ok ? exito({ ...oferta.valor, numero: recibida.numero }) : fallo('inesperado');
}

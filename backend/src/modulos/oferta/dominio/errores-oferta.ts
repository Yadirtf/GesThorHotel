import type { ProblemaOferta } from '@gesthor/catalogo';

export type CodigoErrorOferta =
  | 'oferta.invalida'
  | 'oferta.borrador_cambio'
  | 'oferta.borrador_desactualizado'
  | 'oferta.sin_planes'
  | 'oferta.ninguno_disponible'
  | 'oferta.recomendado_en_camino'
  | 'oferta.sin_publicar'
  | 'consola.solo_operador';

export interface ErrorOferta {
  readonly codigo: CodigoErrorOferta;
  readonly mensaje: string;
  /** Qué está mal en lo que se envió, campo por campo. */
  readonly problemas?: readonly ProblemaOferta[];
}

const MENSAJES: Readonly<Record<CodigoErrorOferta, string>> = {
  'oferta.invalida': 'Revisa los datos marcados',
  'oferta.borrador_cambio': 'Los planes cambiaron en otra pestaña',
  'oferta.borrador_desactualizado':
    'Los módulos de GesThorHotel cambiaron: abre el borrador, revísalo y guárdalo otra vez',
  'oferta.sin_planes': 'Crea un plan para poder publicar',
  'oferta.ninguno_disponible': 'Al menos un plan debe tener solo módulos que ya funcionan',
  'oferta.recomendado_en_camino': 'El plan recomendado tiene módulos en camino: recomienda otro',
  'oferta.sin_publicar': 'Todavía no hay precios publicados',
  'consola.solo_operador': 'Esto es solo para quien administra GesThorHotel',
};

export const errorOferta = (
  codigo: CodigoErrorOferta,
  problemas?: readonly ProblemaOferta[],
): ErrorOferta => ({ codigo, mensaje: MENSAJES[codigo], ...(problemas ? { problemas } : {}) });

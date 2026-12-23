import type { RespuestaOferta } from '../../dominio/oferta-vigente';

export interface LectorOferta {
  /** Los planes y precios publicados ahora mismo. */
  readonly vigente: () => RespuestaOferta;
}

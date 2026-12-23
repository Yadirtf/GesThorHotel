import type { EstadoOferta, OfertaEscrita, Respuesta } from '../../dominio/oferta-editable';

export interface ServicioOferta {
  readonly consultar: () => Respuesta<EstadoOferta>;
  /** Reemplaza el borrador entero, si sigue en esa revisión. */
  readonly guardar: (revision: number, oferta: OfertaEscrita) => Respuesta<void>;
  /** Pone a la vista de todos el borrador de esa revisión. */
  readonly publicar: (revision: number) => Respuesta<void>;
}

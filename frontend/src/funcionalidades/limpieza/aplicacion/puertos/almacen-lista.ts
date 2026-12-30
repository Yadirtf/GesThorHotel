import type { ListaGuardada } from '../../dominio/lista-guardada';

/** La última lista que se vio, guardada en el celular. Solo cabe una. */
export interface AlmacenLista {
  /** null si no hay o si este navegador no deja guardar. */
  readonly leer: () => Promise<ListaGuardada | null>;
  /** null la borra. */
  readonly guardar: (lista: ListaGuardada | null) => Promise<void>;
}

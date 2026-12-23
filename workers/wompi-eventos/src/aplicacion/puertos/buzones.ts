import { type EventoRecibido } from '../../dominio/entrega.js';

export type Recibo = 'recibido' | 'repetido';

/** Donde queda cada evento hasta que el núcleo lo atienda. Uno por llave: el mismo evento no entra dos veces. */
export interface Buzones {
  dejar(llave: string, evento: EventoRecibido): Promise<Recibo>;
}

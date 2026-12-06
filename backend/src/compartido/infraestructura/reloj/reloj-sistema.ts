import type { Reloj } from '../../aplicacion/puertos/reloj';

export class RelojSistema implements Reloj {
  ahora(): Date {
    return new Date();
  }
}

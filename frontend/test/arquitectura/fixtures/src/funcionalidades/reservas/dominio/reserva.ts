// Válido: el dominio puede usar el dominio compartido del workspace (@gesthor/dominio).
import type { Dinero } from '@gesthor/dominio';
import type { Centavos } from '../../../compartido/dominio/centavos';

export interface Reserva {
  readonly id: string;
  readonly saldo: Centavos;
  readonly anticipo?: Dinero;
}

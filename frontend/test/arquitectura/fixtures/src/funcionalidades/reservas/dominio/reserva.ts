import type { Centavos } from '../../../compartido/dominio/centavos';

export interface Reserva {
  readonly id: string;
  readonly saldo: Centavos;
}

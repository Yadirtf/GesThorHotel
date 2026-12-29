import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { EscrituraDeLlegada } from './llegadas';
import type { CambiosReservas } from './reservas';

/** Vende y recibe en una sola transacción, con el turno de reservas de la sede (#103). */
export interface RepositorioSinReserva {
  /** Si `trabajo` devuelve un fallo se deshace todo lo que alcanzó a escribir. */
  recibir<T>(
    contexto: ContextoEmpresa,
    trabajo: (
      ventas: CambiosReservas,
      llegadas: EscrituraDeLlegada,
    ) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}

export const REPOSITORIO_SIN_RESERVA = Symbol('RepositorioSinReserva');

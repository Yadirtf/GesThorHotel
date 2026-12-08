import type { Reserva } from '../dominio/reserva';

export interface RepositorioReservas {
  listar(): Promise<readonly Reserva[]>;
}

export const consultarReservas = (repositorio: RepositorioReservas) => repositorio.listar();

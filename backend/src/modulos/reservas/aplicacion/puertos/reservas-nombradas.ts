import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { VistaReserva } from '../vista-reserva';

/** Reservas de la sede activa como se muestran, con las mismas reglas de nombres que la lista (#94). */
export interface ReservasNombradas {
  /** En el orden de los ids; las que no existan no vienen. */
  leer(contexto: ContextoEmpresa, reservaIds: readonly string[]): Promise<readonly VistaReserva[]>;
}

export const RESERVAS_NOMBRADAS = Symbol('ReservasNombradas');

import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { Reserva } from '../dominio/reserva';
import type { NombresDeHuespedes, NombresDelInventario } from './puertos/nombres';

/** Una reserva con los nombres que la pantalla dice. */
export interface VistaReserva extends Omit<Reserva, 'tipoId' | 'huespedId'> {
  readonly tipo: string;
  /** null: se hizo sin los datos del huésped. */
  readonly huesped: string | null;
}

/** Pone los nombres de hoy, todos en una lectura por módulo. */
export class NombrarReservas {
  constructor(
    private readonly inventario: NombresDelInventario,
    private readonly huespedes: NombresDeHuespedes,
  ) {}

  async ejecutar(
    contexto: ContextoEmpresa,
    reservas: readonly Reserva[],
  ): Promise<readonly VistaReserva[]> {
    if (reservas.length === 0) return [];
    const ids = [...new Set(reservas.flatMap(({ huespedId }) => huespedId ?? []))];
    const [inventario, huespedes] = await Promise.all([
      this.inventario.leer(contexto, [contexto.sedeActivaId]),
      this.huespedes.leer(contexto, ids),
    ]);
    return reservas.map(({ tipoId, huespedId, ...reserva }) => ({
      ...reserva,
      tipo: inventario.get(tipoId) ?? '',
      huesped: huespedId === null ? null : (huespedes.get(huespedId)?.nombre ?? ''),
    }));
  }
}

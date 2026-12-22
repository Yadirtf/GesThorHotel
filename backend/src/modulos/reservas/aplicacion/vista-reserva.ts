import { type Fecha, fechaEn } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import type { Reserva } from '../dominio/reserva';
import type { NombresDeHuespedes, NombresDelInventario } from './puertos/nombres';

/** Una reserva con los nombres que la pantalla dice. */
export interface VistaReserva extends Omit<Reserva, 'tipoId' | 'huespedId'> {
  readonly tipo: string;
  /** null: no autorizó sus datos, o retiró el permiso y su estadía ya terminó. */
  readonly huesped: string | null;
}

/** Pone los nombres de hoy, todos en una lectura por módulo. */
export class NombrarReservas {
  constructor(
    private readonly inventario: NombresDelInventario,
    private readonly huespedes: NombresDeHuespedes,
    private readonly reloj: Reloj,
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
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const nombre = (huespedId: string | null, salida: Fecha): string | null => {
      const huesped = huespedId === null ? undefined : huespedes.get(huespedId);
      // Sin su permiso, el nombre solo se usa para cumplirle la estadía (ADR-0017 punto 6).
      return huesped && (huesped.autoriza || salida >= hoy) ? huesped.nombre : null;
    };
    return reservas.map(({ tipoId, huespedId, ...reserva }) => ({
      ...reserva,
      tipo: inventario.get(tipoId) ?? '',
      huesped: nombre(huespedId, reserva.salida),
    }));
  }
}

import { fechaEn } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type Motivo, motivosPosibles } from '../dominio/cancelacion';
import type { Reserva } from '../dominio/reserva';
import type { NombresDeHuespedes, NombresDelInventario } from './puertos/nombres';

/** Una reserva con los nombres que la pantalla dice. */
export interface VistaReserva extends Omit<Reserva, 'tipoId' | 'huespedId' | 'planId'> {
  readonly tipo: string;
  /** null: no autorizó sus datos, o retiró el permiso y su estadía ya terminó o se canceló. */
  readonly huesped: string | null;
  /** Con qué motivos se puede cancelar hoy. */
  readonly cancelable: readonly Motivo[];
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
    const nombre = ({ huespedId, salida, cancelacion }: Reserva): string | null => {
      const huesped = huespedId === null ? undefined : huespedes.get(huespedId);
      // Sin su permiso, el nombre solo se usa para cumplirle la estadía (ADR-0017 punto 6).
      return huesped && (huesped.autoriza || (salida >= hoy && !cancelacion))
        ? huesped.nombre
        : null;
    };
    return reservas.map((r) => ({
      reservaId: r.reservaId,
      numero: r.numero,
      entrada: r.entrada,
      salida: r.salida,
      personas: r.personas,
      total: r.total,
      plan: r.plan,
      cancelacion: r.cancelacion,
      tipo: inventario.get(r.tipoId) ?? '',
      huesped: nombre(r),
      cancelable: r.cancelacion ? [] : motivosPosibles(r, hoy),
    }));
  }
}

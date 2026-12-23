import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { tienePermiso } from '../../../compartido/dominio/permisos';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { NombresDeHuespedes, NombresDelInventario } from './puertos/nombres';
import type { RepositorioReservas, ReservaPasada } from './puertos/reservas';

const MAXIMO = 20;

export interface VistaReservaPasada extends Omit<ReservaPasada, 'tipoId'> {
  readonly tipo: string;
  readonly sede: string;
}

/** Las reservas de un huésped en las sedes donde quien pregunta lleva reservas, no en todas las que ve (#84). */
export class HistorialDeHuesped {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly inventario: NombresDelInventario,
    private readonly huespedes: NombresDeHuespedes,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    huespedId: string,
  ): Promise<
    Resultado<{ reservas: readonly VistaReservaPasada[]; hayMas: boolean }, ErrorReserva>
  > {
    const sedes = new Map(
      solicitante.acceso.sedes
        .filter(({ rol }) => tienePermiso(rol, 'reservas.gestionar'))
        .map(({ sedeId, nombre }) => [sedeId.toLowerCase(), nombre]),
    );
    const contexto = { ...contextoDe(solicitante), sedesPermitidas: [...sedes.keys()] };
    const huesped = (await this.huespedes.leer(contexto, [huespedId])).get(huespedId);
    if (!huesped) return fallo(errorReserva('reserva.huesped_no_encontrado'));
    // Sin su permiso, sus datos no se usan para nada nuevo (ADR-0015).
    if (!huesped.autoriza) return fallo(errorReserva('reserva.historial_bloqueado'));
    const leidas = await this.reservas.deHuesped(contexto, huespedId, MAXIMO + 1);
    const tipos = await this.inventario.leer(contexto, [...new Set(leidas.map((r) => r.sedeId))]);
    return exito({
      reservas: leidas.slice(0, MAXIMO).map(({ tipoId, ...reserva }) => ({
        ...reserva,
        tipo: tipos.get(tipoId) ?? '',
        sede: sedes.get(reserva.sedeId) ?? '',
      })),
      hayMas: leidas.length > MAXIMO,
    });
  }
}

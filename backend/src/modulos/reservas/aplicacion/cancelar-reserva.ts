import { exito, fallo, fechaEn, horaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import {
  type Cancelacion,
  type Condiciones,
  gratisHasta,
  type Momento,
  type Motivo,
  motivosPosibles,
  penalidadDe,
} from '../dominio/cancelacion';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Reserva } from '../dominio/reserva';
import type { RepositorioReservas } from './puertos/reservas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PedidoDeCancelacion {
  readonly reservaId: string;
  readonly motivo: Motivo;
  /** Lo que se le dijo a quien llama: se compara y no se guarda. */
  readonly penalidadVista: string;
}

export interface CostoDeCancelar {
  readonly gratisHasta: Momento | null;
  /** Solo lo que hoy se puede hacer. */
  readonly opciones: readonly Cancelacion[];
}

const momento = (instante: Date): Momento => ({
  fecha: fechaEn(instante, ZONA_HOTEL),
  hora: horaEn(instante, ZONA_HOTEL),
});

/**
 * Cancela una reserva o marca que no llegó (#95, ADR-0017): libera sus noches y deja anotado lo que corresponde
 * cobrar. No se deshace, porque la habitación pudo venderse otra vez.
 */
export class CancelarReserva {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  /** Lo que se le dice a quien llama, antes de decidir. */
  async consultar(
    solicitante: Solicitante,
    reservaId: string,
  ): Promise<Resultado<CostoDeCancelar, ErrorReserva>> {
    const leida = await this.reservas.paraCancelar(contextoDe(solicitante), reservaId);
    if (!leida) return fallo(errorReserva('reserva.no_encontrada'));
    const { reserva, condiciones } = leida;
    if (reserva.cancelacion) return fallo(errorReserva('reserva.ya_cancelada'));
    const ahora = momento(this.reloj.ahora());
    return exito({
      gratisHasta: gratisHasta(reserva, condiciones),
      opciones: motivosPosibles(reserva, ahora.fecha).map((motivo) => ({
        motivo,
        penalidad: penalidadDe(motivo, reserva, condiciones, ahora),
      })),
    });
  }

  async ejecutar(
    solicitante: Solicitante,
    { reservaId, motivo, penalidadVista }: PedidoDeCancelacion,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const cancelada = await this.reservas.cambiar<Reserva>(contexto, async (cambios) => {
      const leida = await cambios.paraCancelar(reservaId);
      if (!leida) return fallo(errorReserva('reserva.no_encontrada'));
      const { reserva, condiciones, politica } = leida;
      if (reserva.cancelacion) {
        // El mismo pedido otra vez recibe lo que quedó, aunque entretanto haya vencido el plazo.
        return reserva.cancelacion.motivo === motivo
          ? exito(reserva)
          : fallo(errorReserva('reserva.ya_cancelada'));
      }
      const decidida = this.decidir(reserva, condiciones, motivo, penalidadVista);
      if (!decidida.ok) return decidida;
      const { penalidad } = decidida.valor;
      await cambios.cancelar(reservaId, decidida.valor);
      await cambios.registrar({
        tipo: motivo === 'no-show' ? 'reservas.no-show-marcado' : 'reservas.reserva-cancelada',
        ocurridoEn: this.reloj.ahora(),
        carga: {
          ...{ reservaId, numero: reserva.numero, motivo, penalidad, politica },
          ...{ entrada: reserva.entrada, salida: reserva.salida, total: reserva.total },
          gratisHasta: gratisHasta(reserva, condiciones),
          huespedId: reserva.huespedId,
        },
      });
      return exito({ ...reserva, cancelacion: decidida.valor });
    });
    if (!cancelada.ok) return cancelada;
    const [vista] = await this.nombrar.ejecutar(contexto, [cancelada.valor]);
    if (!vista) throw new Error('La reserva cancelada no se pudo mostrar');
    return exito(vista);
  }

  /** Con el turno tomado: el plazo se mira en el instante en que se cancela, no cuando se pidió. */
  private decidir(
    reserva: Reserva,
    condiciones: Condiciones,
    motivo: Motivo,
    penalidadVista: string,
  ): Resultado<Cancelacion, ErrorReserva> {
    const ahora = momento(this.reloj.ahora());
    if (!motivosPosibles(reserva, ahora.fecha).includes(motivo)) {
      return fallo(errorReserva('reserva.no_se_puede_cancelar'));
    }
    const penalidad = penalidadDe(motivo, reserva, condiciones, ahora);
    return penalidad.aTexto() === penalidadVista
      ? exito({ motivo, penalidad })
      : fallo(errorReserva('reserva.penalidad_cambio'));
  }
}

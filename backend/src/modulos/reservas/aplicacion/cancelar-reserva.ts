import { type Dinero, exito, fallo, fechaEn, horaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import {
  type Cancelacion,
  type Momento,
  type Motivo,
  motivosPosibles,
  penalidadDe,
  type PlazoGratis,
  plazoGratis,
} from '../dominio/cancelacion';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Reserva } from '../dominio/reserva';
import type { RepositorioReservas, ReservaConCondiciones } from './puertos/reservas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PedidoDeCancelacion {
  readonly reservaId: string;
  readonly motivo: Motivo;
  /** Lo que se le dijo a quien llama: se compara y no se guarda. */
  readonly penalidadVista: string;
}

export interface CostoDeCancelar {
  readonly plazo: PlazoGratis;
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
    soloVigentes = false,
  ): Promise<Resultado<CostoDeCancelar, ErrorReserva>> {
    const leida = await this.reservas.paraCancelar(contextoDe(solicitante), reservaId);
    const ahora = momento(this.reloj.ahora());
    if (!leida || (soloVigentes && yaTermino(leida.reserva, ahora)))
      return fallo(errorReserva('reserva.no_encontrada'));
    const { reserva, condiciones } = leida;
    if (reserva.cancelacion) return fallo(errorReserva('reserva.ya_cancelada'));
    return exito({
      plazo: plazoGratis(reserva, condiciones),
      opciones: motivosPosibles(reserva, ahora.fecha).map((motivo) => ({
        motivo,
        penalidad: penalidadDe(motivo, reserva, condiciones, ahora),
      })),
    });
  }

  /** `soloVigentes`: una que ya terminó responde igual que si no existiera. */
  async ejecutar(
    solicitante: Solicitante,
    { reservaId, motivo, penalidadVista }: PedidoDeCancelacion,
    soloVigentes = false,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const cancelada = await this.reservas.cambiar<Reserva>(contexto, async (cambios) => {
      const leida = await cambios.paraCancelar(reservaId);
      // Con el turno tomado: el plazo se mira en el instante en que se cancela, no cuando se pidió.
      const instante = this.reloj.ahora();
      const ahora = momento(instante);
      if (!leida || (soloVigentes && yaTermino(leida.reserva, ahora)))
        return fallo(errorReserva('reserva.no_encontrada'));
      const { reserva, condiciones, politica } = leida;
      if (reserva.cancelacion) {
        // El mismo pedido otra vez recibe lo que quedó, aunque entretanto haya vencido el plazo.
        return reserva.cancelacion.motivo === motivo
          ? exito(reserva)
          : fallo(errorReserva('reserva.ya_cancelada'));
      }
      const decidida = decidir(leida, motivo, penalidadVista, ahora);
      if (!decidida.ok) return decidida;
      const { penalidad } = decidida.valor;
      await cambios.cancelar(reservaId, decidida.valor);
      await cambios.registrar({
        tipo: motivo === 'no-show' ? 'reservas.no-show-marcado' : 'reservas.reserva-cancelada',
        ocurridoEn: instante,
        carga: {
          ...{ reservaId, numero: reserva.numero, motivo, penalidad, politica },
          ...{ entrada: reserva.entrada, salida: reserva.salida, total: reserva.total },
          plazoGratis: plazoGratis(reserva, condiciones),
          penalidadPerdonada: perdonada(leida, motivo, ahora),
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
}

const yaTermino = ({ salida }: Reserva, { fecha }: Momento): boolean => salida < fecha;

/** Lo que habría costado si no fuera por el hotel: el dueño ve qué se dejó de cobrar. */
function perdonada(
  { reserva, condiciones }: ReservaConCondiciones,
  motivo: Motivo,
  ahora: Momento,
): Dinero | null {
  const costaba = penalidadDe('huesped', reserva, condiciones, ahora);
  return motivo === 'hotel' && !costaba.esCero() ? costaba : null;
}

function decidir(
  { reserva, condiciones }: ReservaConCondiciones,
  motivo: Motivo,
  penalidadVista: string,
  ahora: Momento,
): Resultado<Cancelacion, ErrorReserva> {
  if (!motivosPosibles(reserva, ahora.fecha).includes(motivo)) {
    return fallo(errorReserva('reserva.no_se_puede_cancelar'));
  }
  const penalidad = penalidadDe(motivo, reserva, condiciones, ahora);
  return penalidad.aTexto() === penalidadVista
    ? exito({ motivo, penalidad })
    : fallo(errorReserva('reserva.penalidad_cambio'));
}

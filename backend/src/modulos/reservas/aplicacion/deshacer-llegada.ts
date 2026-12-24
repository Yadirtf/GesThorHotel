import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { aTiempoDeDeshacer, type MotivoDeDeshacer } from '../dominio/llegada';
import type { Reserva } from '../dominio/reserva';
import { momento } from './momento';
import type { EscrituraDeLlegada, RepositorioLlegadas } from './puertos/llegadas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PedidoDeDeshacer {
  readonly reservaId: string;
  /** La que se miraba: nunca se deshace otra. */
  readonly llegadaId: string;
  readonly motivo: MotivoDeDeshacer;
}

/**
 * Un check-in hecho por error (#98). Lo que pasó queda anotado. Después de una hora lo hace quien supervisa: deshacer
 * y marcar «no llegó» bajaría lo que debe alguien que sí durmió ahí.
 */
export class DeshacerLlegada {
  constructor(
    private readonly llegadas: RepositorioLlegadas,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { reservaId, llegadaId, motivo }: PedidoDeDeshacer,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const supervisa = solicitante.acceso.permisos.includes('reservas.deshacer_llegada');
    const hecha = await this.llegadas.cambiar<Reserva, ErrorReserva>(contexto, async (c) => {
      const que = await c.deReserva(reservaId);
      if (!que) return fallo(errorReserva('reserva.no_encontrada'));
      const { reserva, version } = que;
      const { llegada, numero } = reserva;
      if (llegada?.llegadaId !== llegadaId) {
        // El mismo pedido otra vez: ya quedó deshecha.
        return !llegada && (await c.reservaDe(llegadaId)) === reservaId
          ? exito(reserva)
          : fallo(errorReserva('llegada.no_registrada'));
      }
      const instante = this.reloj.ahora();
      if (reserva.salida < momento(instante).fecha) {
        return fallo(errorReserva('reserva.ya_termino'));
      }
      if (!supervisa && !aTiempoDeDeshacer(llegada, instante)) {
        return fallo(errorReserva('llegada.plazo_para_deshacer'));
      }
      await c.deshacer(reservaId, version);
      await c.registrar({
        tipo: 'reservas.llegada-deshecha',
        ocurridoEn: instante,
        carga: { reservaId, numero, llegadaId, huespedId: llegada.huespedId, motivo },
      });
      if (motivo === 'no-se-quedo') await dejarSucia(c, que.habitacionId, instante);
      return exito({ ...reserva, llegada: null });
    });
    if (!hecha.ok) return hecha;
    const [vista] = await this.nombrar.ejecutar(contexto, [hecha.valor]);
    if (!vista) throw new Error('La reserva no se pudo mostrar');
    return exito(vista);
  }
}

/** Entró y salió: nadie la entrega a otro sin volver a mirarla. */
async function dejarSucia(c: EscrituraDeLlegada, habitacionId: string, ocurridoEn: Date) {
  const antes = await c.ensuciar(habitacionId);
  if (!antes) return;
  const { numero, anterior } = antes;
  await c.registrar({
    tipo: 'habitaciones.estado-cambiado',
    ocurridoEn,
    carga: { habitacionId, numero, anterior, nuevo: 'sucia' },
  });
}

import { exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { impideCambiarHabitacion, type MotivoDeCambio } from '../dominio/cambio-habitacion';
import { type CodigoPropio, type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Reserva } from '../dominio/reserva';
import { dejarSucia } from './dejar-sucia';
import { listasDe } from './habitaciones-listas';
import { momento } from './momento';
import type { Destino } from './puertos/cambio-de-estadia';
import type {
  EscrituraDeHabitacion,
  RepositorioCambioHabitacion,
} from './puertos/cambio-de-habitacion';
import type { ReservaQueLlega } from './puertos/llegadas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PedidoDeHabitacion {
  readonly reservaId: string;
  readonly habitacionId: string;
  /** La que se miraba al decidir. */
  readonly versionVista: number;
  readonly motivo: MotivoDeCambio;
}

const no = (codigo: CodigoPropio) => fallo(errorReserva(codigo));

/** Pasa a otra habitación a quien ya está adentro, desde hoy y por el mismo precio (#103, ADR-0037). */
export class CambiarHabitacion {
  constructor(
    private readonly cambios: RepositorioCambioHabitacion,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  /** `soloVigentes`: una cancelada o que ya terminó responde igual que si no existiera. */
  async ejecutar(
    solicitante: Solicitante,
    pedido: PedidoDeHabitacion,
    soloVigentes = false,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const hecho = await this.cambios.cambiar<Reserva>(contexto, async (c) => {
      const que = await c.deReserva(pedido.reservaId);
      const instante = this.reloj.ahora();
      const hoy = momento(instante).fecha;
      if (!que || (soloVigentes && (que.reserva.cancelacion || que.reserva.salida < hoy))) {
        return no('reserva.no_encontrada');
      }
      const { reserva } = que;
      // El mismo pedido otra vez: ya quedó, aunque mientras tanto haya salido.
      const yaQuedo = reserva.llegada !== null && que.habitacionId === pedido.habitacionId;
      if (yaQuedo) return exito(reserva);
      const impide = impideCambiarHabitacion(reserva, hoy);
      if (impide) return no(impide);
      if (que.version !== pedido.versionVista) return no('reserva.cambio_entretanto');
      await c.retener([que.habitacionId, pedido.habitacionId]);
      const destino = await comprobar(c, que, pedido.habitacionId, hoy);
      if (!destino.ok) return destino;
      await pasar(c, que, pedido, destino.valor, instante);
      return exito(reserva);
    });
    if (!hecho.ok) return hecho;
    const [vista] = await this.nombrar.ejecutar(contexto, [hecho.valor]);
    if (!vista) throw new Error('La reserva que cambió de habitación no se pudo mostrar');
    return exito(vista);
  }
}

/** Donde caben, libre desde hoy y lista para entregarla: se entra ya. */
async function comprobar(
  cambios: EscrituraDeHabitacion,
  { reserva: { reservaId, personas, salida } }: ReservaQueLlega,
  habitacionId: string,
  hoy: Fecha,
): Promise<Resultado<Destino, ErrorReserva>> {
  const destino = await cambios.destino(habitacionId);
  if (!destino) return no('reserva.habitacion_no_disponible');
  if (destino.fueraDeServicio) return no('reserva.habitacion_fuera_de_servicio');
  if (personas > destino.capacidad) return no('reserva.no_caben_en_habitacion');
  const desdeHoy = { habitacionId, entrada: hoy, salida };
  if (await cambios.ocupadaPorOtra(reservaId, desdeHoy, hoy)) {
    return no('reserva.habitacion_ocupada');
  }
  const listas = await listasDe(cambios, [habitacionId], reservaId, hoy);
  return listas.has(habitacionId) ? exito(destino) : no('llegada.habitacion_no_lista');
}

async function pasar(
  cambios: EscrituraDeHabitacion,
  { reserva, habitacionId: dejada, version }: ReservaQueLlega,
  { habitacionId, motivo }: PedidoDeHabitacion,
  destino: Destino,
  ocurridoEn: Date,
): Promise<void> {
  const { reservaId, numero, tipoId } = reserva;
  await cambios.pasar(reservaId, version, habitacionId);
  await cambios.registrar({
    tipo: 'reservas.habitacion-cambiada',
    ocurridoEn,
    carga: {
      ...{ reservaId, numero, huespedId: reserva.llegada?.huespedId ?? null, motivo },
      anterior: { habitacionId: dejada, habitacion: await cambios.numero(dejada) },
      nueva: { habitacionId, habitacion: destino.numero },
      otroTipo: destino.tipoId !== tipoId,
    },
  });
  await dejarSucia(cambios, dejada, ocurridoEn);
}

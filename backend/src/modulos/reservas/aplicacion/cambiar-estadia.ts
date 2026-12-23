import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { impideCambiar, type Lugar, mismoLugar } from '../dominio/cambio-estadia';
import {
  type Condiciones,
  type Momento,
  penalidadDe,
  type PlazoGratis,
  plazoGratis,
} from '../dominio/cancelacion';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { nochesEscritas, vendiblesDesde } from '../dominio/noches';
import type { Reserva } from '../dominio/reserva';
import { comprobarDestino } from './comprobar-destino';
import { momento } from './momento';
import { type PrecioDelCambio, type PrecioDeLasNoches, sumar } from './precio-del-cambio';
import type {
  EscrituraDeCambio,
  RepositorioCambios,
  ReservaParaCambiar,
} from './puertos/cambio-de-estadia';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface LugarPedido {
  readonly habitacionId: string;
  readonly entrada: string;
  readonly salida: string;
}

export interface PedidoDeCambio extends LugarPedido {
  readonly reservaId: string;
  /** La que se miraba al decidir. */
  readonly versionVista: number;
  /** El total que se le dijo al huésped; null si no se habló de precio porque no cambiaba. */
  readonly totalVisto: string | null;
}

export interface CotizacionDeCambio {
  readonly totalAntes: Dinero;
  readonly total: Dinero;
  readonly agregadas: number;
  readonly quitadas: number;
  /** La habitación es de otro tipo que el vendido: el precio no cambia por eso. */
  readonly otroTipo: boolean;
  /** Hasta cuándo se podría cancelar gratis con esas fechas. */
  readonly plazo: PlazoGratis;
  /** Con esas fechas cancelar ya cuesta: después no se le podrían quitar noches. */
  readonly cancelarCuesta: boolean;
}

type ErrorDeCambio = ErrorReserva | 'requiere-contrasena';

/**
 * Mueve una reserva de habitación o le cambia las fechas (#85, ADR-0017). Una noche ya vendida conserva su precio; la
 * que se agrega vale lo de hoy y la que se quita deja de contar.
 */
export class CambiarEstadia {
  constructor(
    private readonly cambios: RepositorioCambios,
    private readonly precios: PrecioDeLasNoches,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  /** Cómo quedaría, para decírselo al huésped antes de decidir. No guarda nada. */
  async cotizar(
    solicitante: Solicitante,
    reservaId: string,
    pedido: LugarPedido,
    soloVigentes = false,
  ): Promise<Resultado<CotizacionDeCambio, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const ahora = momento(this.reloj.ahora());
    const leida = await this.cambios.leer(contexto, (l) => l.paraCambiar(reservaId));
    if (!leida || (soloVigentes && leida.lugar.salida < ahora.fecha)) return noEncontrada();
    const lugar = lugarPosible(leida, pedido, ahora);
    if (!lugar.ok) return lugar;
    const precio = await this.precios.calcular(contexto, leida, lugar.valor, ahora.fecha);
    if (!precio.ok) return precio;
    const destino = await this.cambios.leer(contexto, (l) =>
      comprobarDestino(l, leida, lugar.valor, ahora.fecha),
    );
    if (!destino.ok) return destino;
    const { reserva, condiciones } = leida;
    const total = totalCon(leida, precio.valor);
    return exito({
      ...{ totalAntes: reserva.total, total },
      agregadas: precio.valor.agregadas.length,
      quitadas: precio.valor.quitadas.length,
      otroTipo: destino.valor.tipoId !== reserva.tipoId,
      plazo: plazoGratis(lugar.valor, condiciones),
      cancelarCuesta: cuesta({ ...lugar.valor, total }, condiciones, ahora),
    });
  }

  /** `conPin`: una que ya terminó no se encuentra, y bajar el total pide la contraseña. */
  async ejecutar(
    solicitante: Solicitante,
    pedido: PedidoDeCambio,
    conPin = false,
  ): Promise<Resultado<VistaReserva, ErrorDeCambio>> {
    const contexto = contextoDe(solicitante);
    const { reservaId } = pedido;
    const noches = nochesEscritas(pedido);
    if (!noches.ok) return noches;
    const despues: Lugar = { habitacionId: pedido.habitacionId, ...noches.valor };
    const previa = await this.cambios.leer(contexto, (l) => l.paraCambiar(reservaId));
    const hoy = momento(this.reloj.ahora()).fecha;
    if (!previa || (conPin && previa.lugar.salida < hoy)) return noEncontrada();
    // Se calcula antes de tomar el turno. Un rechazo espera: si el cambio ya quedó, un reintento recibe que sí.
    const precio = await this.precios.calcular(contexto, previa, despues, hoy);
    const cambiada = await this.cambios.cambiar<Reserva, ErrorDeCambio>(contexto, async (c) => {
      const leida = await c.paraCambiar(reservaId);
      if (!leida) return noEncontrada();
      if (leida.reserva.cancelacion) return fallo(errorReserva('reserva.ya_cancelada'));
      if (mismoLugar(leida.lugar, despues)) return yaQuedo(leida.reserva, pedido);
      if (leida.version !== pedido.versionVista || leida.version !== previa.version) {
        return fallo(errorReserva('reserva.cambio_entretanto'));
      }
      const instante = this.reloj.ahora();
      const posible = lugarPosible(leida, pedido, momento(instante));
      if (!posible.ok) return posible;
      return precio.ok
        ? mover(c, leida, despues, precio.valor, { pedido, conPin, instante })
        : precio;
    });
    if (!cambiada.ok) return cambiada;
    const [vista] = await this.nombrar.ejecutar(contexto, [cambiada.valor]);
    if (!vista) throw new Error('La reserva cambiada no se pudo mostrar');
    return exito(vista);
  }
}

const noEncontrada = () => fallo(errorReserva('reserva.no_encontrada'));

/** Otra persona pudo dejarla igual por otro precio: vale el que se le dijo al huésped. */
const yaQuedo = (reserva: Reserva, { totalVisto }: PedidoDeCambio) =>
  totalVisto === null || totalVisto === reserva.total.aTexto()
    ? exito(reserva)
    : fallo(errorReserva('reserva.precio_cambio'));

const cuesta = (
  reserva: Pick<Reserva, 'entrada' | 'salida' | 'total'>,
  condiciones: Condiciones,
  ahora: Momento,
): boolean => !penalidadDe('huesped', reserva, condiciones, ahora).esCero();

const totalCon = ({ noches }: ReservaParaCambiar, { agregadas, quitadas }: PrecioDelCambio) =>
  sumar([...noches.filter(({ fecha }) => !quitadas.includes(fecha)), ...agregadas]);

/** Las fechas se pueden pedir y la reserva admite ese cambio en este momento. */
function lugarPosible(
  { reserva, condiciones, lugar: antes }: ReservaParaCambiar,
  pedido: LugarPedido,
  ahora: Momento,
): Resultado<Lugar, ErrorReserva> {
  const noches = nochesEscritas(pedido);
  if (!noches.ok) return noches;
  const despues: Lugar = { habitacionId: pedido.habitacionId, ...noches.valor };
  const impide = impideCambiar(reserva, antes, despues, {
    hoy: ahora.fecha,
    cancelarCuesta: cuesta(reserva, condiciones, ahora),
  });
  if (impide) return fallo(errorReserva(impide));
  if (despues.entrada !== antes.entrada) {
    if (despues.entrada < ahora.fecha) {
      return fallo(errorDisponibilidad('disponibilidad.entrada_pasada'));
    }
    const aTiempo = vendiblesDesde(despues, ahora.fecha);
    if (!aTiempo.ok) return aTiempo;
  }
  return exito(despues);
}

async function mover(
  cambios: EscrituraDeCambio,
  leida: ReservaParaCambiar,
  despues: Lugar,
  noches: PrecioDelCambio,
  { pedido, conPin, instante }: { pedido: PedidoDeCambio; conPin: boolean; instante: Date },
): Promise<Resultado<Reserva, ErrorDeCambio>> {
  const { reserva, lugar: antes, version } = leida;
  const total = totalCon(leida, noches);
  if (total.aTexto() !== (pedido.totalVisto ?? reserva.total.aTexto())) {
    return fallo(errorReserva('reserva.precio_cambio'));
  }
  if (conPin && total.esMenorQue(reserva.total)) return fallo('requiere-contrasena');
  if (!(await cambios.retenerSede())) return fallo(errorReserva('reserva.sede_inactiva'));
  const destino = await comprobarDestino(cambios, leida, despues, momento(instante).fecha);
  if (!destino.ok) return destino;
  const origen =
    antes.habitacionId === despues.habitacionId
      ? destino.valor
      : await cambios.destino(antes.habitacionId);
  const { reservaId, numero, huespedId } = reserva;
  await cambios.mover({ reservaId, lugar: despues, version, ...noches });
  await cambios.registrar({
    tipo: 'reservas.estadia-cambiada',
    ocurridoEn: instante,
    carga: {
      ...{ reservaId, numero, huespedId },
      anterior: { ...antes, habitacion: origen?.numero ?? null, total: reserva.total },
      nueva: { ...despues, habitacion: destino.valor.numero, total },
    },
  });
  return exito({ ...reserva, entrada: despues.entrada, salida: despues.salida, total });
}

import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type CodigoPropio, type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { entraYa } from '../dominio/llegada';
import { nochesEscritas } from '../dominio/noches';
import { type DatosReserva, mismaReserva, type Reserva } from '../dominio/reserva';
import type { PedidoDeReserva } from './crear-reserva';
import { momento } from './momento';
import type { PrecioDeVenta, Venta } from './precio-de-venta';
import type { EscrituraDeLlegada } from './puertos/llegadas';
import type { NombresDeHuespedes } from './puertos/nombres';
import type { CambiosReservas } from './puertos/reservas';
import type { RepositorioSinReserva } from './puertos/sin-reserva';
import { registrarLlegada, type Situacion } from './registrar-llegada';
import { venderHabitacion } from './vender-habitacion';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PedidoSinReserva extends PedidoDeReserva {
  /** La que se le entrega: aquí siempre se elige. */
  readonly habitacionId: string;
  /** Lo genera la app, igual que `reservaId`: repetir el pedido no lo recibe dos veces. */
  readonly llegadaId: string;
}

interface Pedida {
  readonly pedido: PedidoSinReserva;
  readonly datos: DatosReserva;
  readonly conPin: boolean;
}

type Hecho = Resultado<Reserva, ErrorReserva>;
const no = (codigo: CodigoPropio) => fallo(errorReserva(codigo));

/** Llega sin reserva (#103): se le vende la habitación y se le entrega en un paso, todo o nada. */
export class RecibirSinReserva {
  constructor(
    private readonly recepcion: RepositorioSinReserva,
    private readonly precio: PrecioDeVenta,
    private readonly huespedes: NombresDeHuespedes,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    pedido: PedidoSinReserva,
    conPin = false,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const noches = nochesEscritas(pedido);
    if (!noches.ok) return noches;
    const { tipoId, personas, huespedId, planId, companiaId, totalVisto } = pedido;
    const datos = { ...noches.valor, tipoId, personas, huespedId, planId, companiaId };
    const contexto = contextoDe(solicitante);
    const instante = this.reloj.ahora();
    // Antes del turno, y el rechazo espera: si ya quedó, un reintento la recibe aunque cambie el precio o amanezca.
    const [vendible, conocidos] = await Promise.all([
      entraYa(datos.entrada, instante)
        ? this.precio.comprobar(
            contexto,
            { ...datos, noches: noches.valor, habitaciones: [datos], totalVisto },
            momento(instante).fecha,
          )
        : no('llegada.entrada_no_es_hoy'),
      this.huespedes.leer(contexto, huespedId === null ? [] : [huespedId]),
    ]);
    const conocido = huespedId === null ? undefined : conocidos.get(huespedId);
    const hecha = await this.recepcion.recibir(contexto, async (ventas, llegadas) => {
      const previa = await ventas.leer(pedido.reservaId);
      if (previa) return repetida(ventas, llegadas, previa, { pedido, datos, conPin });
      if (!vendible.ok) return vendible;
      return recibir(ventas, llegadas, { pedido, datos }, vendible.valor, { conocido, instante });
    });
    if (!hecha.ok) return hecha;
    const [vista] = await this.nombrar.ejecutar(contexto, [hecha.valor]);
    if (!vista) throw new Error('La reserva recibida no se pudo mostrar');
    return exito(vista);
  }
}

async function recibir(
  ventas: CambiosReservas,
  llegadas: EscrituraDeLlegada,
  { pedido, datos }: Omit<Pedida, 'conPin'>,
  venta: Venta,
  situacion: Situacion,
): Promise<Hecho> {
  const { reservaId, llegadaId } = pedido;
  const vendida = await venderHabitacion(ventas, pedido, datos, venta, situacion.instante);
  if (!vendida.ok) return vendida;
  const que = await llegadas.deReserva(reservaId);
  if (!que) throw new Error('La reserva recién vendida no se encontró');
  const { huespedId } = datos;
  const llegada = { reservaId, llegadaId, huespedId, versionVista: que.version, yaEstaba: false };
  return registrarLlegada(llegadas, que, llegada, situacion);
}

/** El mismo pedido otra vez, o un id que ya se usó para otra cosa. */
async function repetida(
  ventas: CambiosReservas,
  llegadas: EscrituraDeLlegada,
  previa: Reserva,
  { pedido, datos, conPin }: Pedida,
): Promise<Hecho> {
  // Con PIN la empresa no se ve: que sea otra tampoco se puede deducir del rechazo (ADR-0026).
  const pedida = conPin ? { ...datos, companiaId: previa.companiaId } : datos;
  const misma =
    previa.grupo === null &&
    mismaReserva(previa, pedida, pedido.totalVisto) &&
    (await ventas.habitacionDe(previa.reservaId)) === pedido.habitacionId;
  if (!misma) return no('reserva.id_en_uso');
  if (previa.llegada?.llegadaId === pedido.llegadaId) return exito(previa);
  const deshecha = (await llegadas.reservaDe(pedido.llegadaId)) === previa.reservaId;
  return no(deshecha ? 'llegada.deshecha' : 'reserva.id_en_uso');
}

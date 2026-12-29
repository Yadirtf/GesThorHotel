import { exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { primeraLibre } from '../dominio/disponibilidad';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { nochesEscritas, vendiblesDesde } from '../dominio/noches';
import { type DatosReserva, mismaReserva, type Reserva } from '../dominio/reserva';
import type { PrecioDeVenta, Venta } from './precio-de-venta';
import { type CambiosReservas, numeroDe, type RepositorioReservas } from './puertos/reservas';
import { reservaCreada } from './reserva-creada';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PedidoDeReserva extends Omit<DatosReserva, 'entrada' | 'salida'> {
  readonly reservaId: string;
  readonly entrada: string;
  readonly salida: string;
  /** La que se tocó en el calendario (#85); null: la primera libre del tipo. */
  readonly habitacionId: string | null;
  /** El que se le dijo a quien llama: se compara y nunca se guarda. */
  readonly totalVisto: string;
}

/**
 * Vende una habitación del tipo pedido (#80, ADR-0017): reserva, noches ocupadas, precio de cada noche, política y
 * evento, todo o nada. De dos intentos a la vez por la última, uno la recibe y el otro «no quedan».
 */
export class CrearReserva {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly precio: PrecioDeVenta,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { reservaId, totalVisto, habitacionId, ...pedido }: PedidoDeReserva,
    conPin = false,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const noches = nochesEscritas(pedido);
    if (!noches.ok) return noches;
    const datos: DatosReserva = { ...pedido, ...noches.valor };
    const contexto = contextoDe(solicitante);
    // Se lee antes de tomar el turno. Un rechazo espera: si la reserva ya quedó, un reintento la recibe aunque
    // entretanto haya cambiado el precio o el día.
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const aTiempo = vendiblesDesde(noches.valor, hoy);
    const vendible = aTiempo.ok
      ? await this.precio.comprobar(
          contexto,
          { ...datos, noches: noches.valor, habitaciones: [datos], totalVisto },
          hoy,
        )
      : aTiempo;
    const creada = await this.reservas.cambiar(contexto, async (cambios) => {
      const previa = await cambios.leer(reservaId);
      if (previa) {
        // Si se eligió otra habitación tampoco es el mismo pedido: no se dice que sí a la que no quedó.
        const misma =
          habitacionId === null || habitacionId === (await cambios.habitacionDe(reservaId));
        // Con PIN la empresa no se ve: que sea otra tampoco se puede deducir del rechazo (ADR-0026).
        const pedida = conPin ? { ...datos, companiaId: previa.companiaId } : datos;
        return misma && previa.grupo === null && mismaReserva(previa, pedida, totalVisto)
          ? exito(previa)
          : fallo(errorReserva('reserva.id_en_uso'));
      }
      return vendible.ok
        ? this.vender(cambios, { reservaId, habitacionId }, datos, vendible.valor)
        : vendible;
    });
    if (!creada.ok) return creada;
    const [vista] = await this.nombrar.ejecutar(contexto, [creada.valor]);
    if (!vista) throw new Error('La reserva creada no se pudo mostrar');
    return exito(vista);
  }

  private async vender(
    cambios: CambiosReservas,
    { reservaId, habitacionId: elegida }: Pick<PedidoDeReserva, 'reservaId' | 'habitacionId'>,
    datos: DatosReserva,
    { precios, plan, hoy }: Venta,
  ): Promise<Resultado<Reserva, ErrorReserva>> {
    const [precio] = precios;
    if (!precio) throw new Error('No llegó el precio pedido');
    const { noches, total } = precio;
    if (!(await cambios.retenerSede())) return fallo(errorReserva('reserva.sede_inactiva'));
    const activas = await cambios.retenerActivas(datos.tipoId);
    const ocupadas = await cambios.ocupadas(datos, hoy);
    const candidatas = elegida === null ? activas : activas.filter((id) => id === elegida);
    const habitacionId = primeraLibre(candidatas, ocupadas, await cambios.fueraDeServicio());
    if (!habitacionId) {
      return fallo(
        elegida === null
          ? errorDisponibilidad('disponibilidad.agotada')
          : errorReserva('reserva.habitacion_ocupada'),
      );
    }
    const noReembolsableDesde = plan?.noReembolsable ? hoy : null;
    const nueva = { ...datos, reservaId, habitacionId, noches, noReembolsableDesde };
    const creadas = await cambios.crear([nueva], null);
    const numero = numeroDe(creadas.numeros, reservaId);
    await cambios.registrar(reservaCreada(nueva, creadas, this.reloj.ahora()));
    return exito({
      ...{ ...datos, reservaId, numero, total },
      noReembolsable: plan?.noReembolsable ?? false,
      grupo: null,
      cancelacion: null,
      llegada: null,
      cierre: null,
    });
  }
}

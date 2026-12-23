import { Dinero, exito, fallo, type Fecha, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { primeraLibre } from '../dominio/disponibilidad';
import { minimaIncumplida } from '../dominio/estancia-minima';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorEstanciaMinima, errorReserva } from '../dominio/errores-reserva';
import { nochesEscritas, vendiblesDesde } from '../dominio/noches';
import { type DatosReserva, mismaReserva, type Reserva } from '../dominio/reserva';
import type { RepositorioEstadias } from './puertos/estadias';
import type { NombresDeHuespedes } from './puertos/nombres';
import type { PlanOfrecido, PrecioDeEstadia, PreciosDeEstadia } from './puertos/precios-de-estadia';
import type { CambiosReservas, RepositorioReservas } from './puertos/reservas';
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

/** Lo que se comprobó antes de tomar el turno: el precio de ahora, ya con el plan. */
interface Venta extends PrecioDeEstadia {
  readonly plan: PlanOfrecido | null;
  readonly hoy: Fecha;
}

/**
 * Vende una habitación del tipo pedido (#80, ADR-0017): reserva, noches ocupadas, precio de cada noche, política y
 * evento, todo o nada. De dos intentos a la vez por la última, uno la recibe y el otro «no quedan».
 */
export class CrearReserva {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly estadias: RepositorioEstadias,
    private readonly precios: PreciosDeEstadia,
    private readonly huespedes: NombresDeHuespedes,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { reservaId, totalVisto, habitacionId, ...pedido }: PedidoDeReserva,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const noches = nochesEscritas(pedido);
    if (!noches.ok) return noches;
    const datos: DatosReserva = { ...pedido, ...noches.valor };
    const contexto = contextoDe(solicitante);
    // Se lee antes de tomar el turno. Un rechazo espera: si la reserva ya quedó, un reintento la recibe aunque
    // entretanto haya cambiado el precio o el día.
    const hoy = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const aTiempo = vendiblesDesde(noches.valor, hoy);
    const vendible = aTiempo.ok ? await this.comprobar(contexto, datos, hoy, totalVisto) : aTiempo;
    const creada = await this.reservas.cambiar(contexto, async (cambios) => {
      const previa = await cambios.leer(reservaId);
      if (previa) {
        // Si se eligió otra habitación tampoco es el mismo pedido: no se dice que sí a la que no quedó.
        const misma =
          habitacionId === null || habitacionId === (await cambios.habitacionDe(reservaId));
        return misma && mismaReserva(previa, datos, totalVisto)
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

  /** Con el precio de ahora, o por qué no se le puede vender. */
  private async comprobar(
    contexto: ContextoEmpresa,
    datos: DatosReserva,
    hoy: Fecha,
    totalVisto: string,
  ): Promise<Resultado<Venta, ErrorReserva>> {
    const { tipoId, huespedId } = datos;
    const [{ tipos }, huespedes] = await Promise.all([
      this.estadias.leer(contexto, datos, hoy),
      this.huespedes.leer(contexto, huespedId === null ? [] : [huespedId]),
    ]);
    const tipo = tipos.find((t) => t.tipoId === tipoId);
    // Lo mismo si es de otra sede o no existe: la respuesta no dice cuál.
    if (!tipo) return fallo(errorDisponibilidad('disponibilidad.agotada'));
    const cotizadas = await this.precios.cotizar(contexto, [
      { ...datos, capacidad: tipo.capacidad },
    ]);
    const minima = minimaIncumplida(datos, hoy, cotizadas.minimos);
    if (minima !== null) return fallo(errorEstanciaMinima(minima));
    const [precio] = cotizadas.precios;
    if (!precio) throw new Error('No llegó el precio pedido');
    if (!precio.ok) return precio;
    const plan = cotizadas.planes.find((p) => p.planId === datos.planId) ?? null;
    // Antes que el precio: sin su plan, el total sería otro y diría que cambió.
    if (datos.planId !== null && !plan) return fallo(errorReserva('reserva.plan_no_disponible'));
    const { noches, total } = plan
      ? this.aplicar(precio.valor, plan, datos.personas)
      : precio.valor;
    if (total.aTexto() !== totalVisto) {
      return fallo(errorReserva('reserva.precio_cambio'));
    }
    if (huespedId !== null && huespedes.get(huespedId)?.autoriza !== true) {
      return fallo(errorReserva('reserva.huesped_no_disponible'));
    }
    return exito({ noches, total, plan, hoy });
  }

  private aplicar(
    { noches }: PrecioDeEstadia,
    plan: PlanOfrecido,
    personas: number,
  ): PrecioDeEstadia {
    const conPlan = noches.map(({ fecha, precio }) => ({
      fecha,
      precio: this.precios.conPlan(precio, plan, personas),
    }));
    return {
      noches: conPlan,
      total: conPlan.reduce((t, { precio }) => t.sumar(precio), Dinero.cero()),
    };
  }

  private async vender(
    cambios: CambiosReservas,
    { reservaId, habitacionId: elegida }: Pick<PedidoDeReserva, 'reservaId' | 'habitacionId'>,
    datos: DatosReserva,
    { noches, total, plan, hoy }: Venta,
  ): Promise<Resultado<Reserva, ErrorReserva>> {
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
    const { numero, politica } = await cambios.crear({
      ...datos,
      ...{ reservaId, habitacionId, noches },
      noReembolsableDesde: plan?.noReembolsable ? hoy : null,
    });
    await cambios.registrar({
      tipo: 'reservas.reserva-creada',
      ocurridoEn: this.reloj.ahora(),
      carga: { reservaId, numero, ...datos, habitacionId, politica, total },
    });
    return exito({
      ...{ ...datos, reservaId, numero, total },
      noReembolsable: plan?.noReembolsable ?? false,
      cancelacion: null,
    });
  }
}

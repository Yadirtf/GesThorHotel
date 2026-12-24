import { Dinero, exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { TipoConHabitaciones } from '../dominio/disponibilidad';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorEstanciaMinima, errorReserva } from '../dominio/errores-reserva';
import { minimaIncumplida } from '../dominio/estancia-minima';
import type { Noches } from '../dominio/noches';
import type { RepositorioEstadias } from './puertos/estadias';
import type { NombresDeHuespedes } from './puertos/nombres';
import type { PlanOfrecido, PrecioDeEstadia, PreciosDeEstadia } from './puertos/precios-de-estadia';

export interface PedidoDeVenta {
  readonly noches: Noches;
  /** null: tarifa normal. Uno para todas. */
  readonly planId: string | null;
  readonly huespedId: string | null;
  readonly habitaciones: readonly { readonly tipoId: string; readonly personas: number }[];
  readonly totalVisto: string;
  /** Ya se cumplió al apartarlas: una regla de después no las deja sin confirmar. */
  readonly sinEstanciaMinima?: boolean;
}

/** Lo que se comprobó antes de tomar el turno: el precio de ahora, ya con el plan. */
export interface Venta {
  /** En el orden de las habitaciones pedidas. */
  readonly precios: readonly PrecioDeEstadia[];
  readonly tipos: readonly TipoConHabitaciones[];
  readonly plan: PlanOfrecido | null;
  readonly hoy: Fecha;
}

/** Cuánto vale hoy lo que se pide, o por qué no se le puede vender (#80, #93). */
export class PrecioDeVenta {
  constructor(
    private readonly estadias: RepositorioEstadias,
    private readonly precios: PreciosDeEstadia,
    private readonly huespedes: NombresDeHuespedes,
  ) {}

  async comprobar(
    contexto: ContextoEmpresa,
    { noches, planId, huespedId, habitaciones, totalVisto, sinEstanciaMinima }: PedidoDeVenta,
    hoy: Fecha,
  ): Promise<Resultado<Venta, ErrorReserva>> {
    const [{ tipos }, huespedes] = await Promise.all([
      this.estadias.leer(contexto, noches, hoy),
      this.huespedes.leer(contexto, huespedId === null ? [] : [huespedId]),
    ]);
    const pedidos = habitaciones.flatMap(({ tipoId, personas }) => {
      const tipo = tipos.find((t) => t.tipoId === tipoId);
      return tipo ? [{ ...noches, tipoId, personas, capacidad: tipo.capacidad }] : [];
    });
    // Lo mismo si el tipo es de otra sede o no existe: la respuesta no dice cuál.
    if (pedidos.length < habitaciones.length) {
      return fallo(errorDisponibilidad('disponibilidad.agotada'));
    }
    const cotizadas = await this.precios.cotizar(contexto, pedidos);
    const minima = minimaIncumplida(noches, hoy, cotizadas.minimos);
    if (minima !== null && !sinEstanciaMinima) return fallo(errorEstanciaMinima(minima));
    const plan = cotizadas.planes.find((p) => p.planId === planId) ?? null;
    const precios: PrecioDeEstadia[] = [];
    for (const [i, precio] of cotizadas.precios.entries()) {
      if (!precio.ok) return precio;
      precios.push(
        plan ? this.aplicar(precio.valor, plan, pedidos[i]?.personas ?? 0) : precio.valor,
      );
    }
    if (precios.length < pedidos.length) throw new Error('No llegaron los precios pedidos');
    // Antes que el precio: sin su plan, el total sería otro y diría que cambió.
    if (planId !== null && !plan) return fallo(errorReserva('reserva.plan_no_disponible'));
    if (sumar(precios).aTexto() !== totalVisto) return fallo(errorReserva('reserva.precio_cambio'));
    if (huespedId !== null && huespedes.get(huespedId)?.autoriza !== true) {
      return fallo(errorReserva('reserva.huesped_no_disponible'));
    }
    return exito({ precios, tipos, plan, hoy });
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
}

export const sumar = (precios: readonly { readonly total: Dinero }[]): Dinero =>
  precios.reduce((t, { total }) => t.sumar(total), Dinero.cero());

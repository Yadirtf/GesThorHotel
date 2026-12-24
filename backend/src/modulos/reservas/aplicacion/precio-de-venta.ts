import { Dinero, exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { TipoConHabitaciones } from '../dominio/disponibilidad';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorEstanciaMinima, errorReserva } from '../dominio/errores-reserva';
import { minimaIncumplida } from '../dominio/estancia-minima';
import type { Noches } from '../dominio/noches';
import type { RepositorioEstadias } from './puertos/estadias';
import type { LeerCompania, NombresDeHuespedes } from './puertos/nombres';
import type { PlanOfrecido, PrecioDeEstadia, PreciosDeEstadia } from './puertos/precios-de-estadia';

export interface PedidoDeVenta {
  readonly noches: Noches;
  /** null: tarifa normal. Uno para todas. */
  readonly planId: string | null;
  readonly huespedId: string | null;
  /** Por cuál empresa viene (#92). */
  readonly companiaId: string | null;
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
    private readonly leerCompania: LeerCompania,
  ) {}

  async comprobar(
    contexto: ContextoEmpresa,
    { noches, planId, habitaciones, totalVisto, sinEstanciaMinima, ...aQuien }: PedidoDeVenta,
    hoy: Fecha,
  ): Promise<Resultado<Venta, ErrorReserva>> {
    const [{ tipos }, impedimento] = await Promise.all([
      this.estadias.leer(contexto, noches, hoy),
      this.porQueNo(contexto, aQuien),
    ]);
    const pedidos = habitaciones.flatMap(({ tipoId, personas }) => {
      const tipo = tipos.find((t) => t.tipoId === tipoId);
      return tipo ? [{ ...noches, tipoId, personas, capacidad: tipo.capacidad }] : [];
    });
    // Lo mismo si el tipo es de otra sede o no existe: la respuesta no dice cuál.
    if (pedidos.length < habitaciones.length) {
      return fallo(errorDisponibilidad('disponibilidad.agotada'));
    }
    const cotizadas = await this.precios.cotizar(contexto, pedidos, aQuien);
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
    // Antes que el plan: sin su empresa no hay convenio, y ese es el motivo.
    if (impedimento === 'reserva.compania_no_disponible') return fallo(errorReserva(impedimento));
    // Antes que el precio: sin su plan, el total sería otro y diría que cambió.
    if (planId !== null && !plan) return fallo(errorReserva('reserva.plan_no_disponible'));
    if (sumar(precios).aTexto() !== totalVisto) return fallo(errorReserva('reserva.precio_cambio'));
    return impedimento ? fallo(errorReserva(impedimento)) : exito({ precios, tipos, plan, hoy });
  }

  /** Por qué no se puede guardar a su nombre, si hay un motivo. */
  private async porQueNo(
    contexto: ContextoEmpresa,
    { huespedId, companiaId }: Pick<PedidoDeVenta, 'huespedId' | 'companiaId'>,
  ) {
    const [huespedes, compania] = await Promise.all([
      this.huespedes.leer(contexto, huespedId === null ? [] : [huespedId]),
      companiaId === null ? null : this.leerCompania(contexto, companiaId),
    ]);
    const huesped = huespedId === null ? null : huespedes.get(huespedId);
    if (huesped !== null && huesped?.autoriza !== true) return 'reserva.huesped_no_disponible';
    if (companiaId === null) return null;
    // Lo mismo si es de otro hotel, no existe o está archivada: la respuesta no dice cuál.
    if (compania?.archivada !== false) return 'reserva.compania_no_disponible';
    // Juntos dicen por quién viene esa persona: es un dato suyo (ADR-0015).
    return huesped?.cubreCompania === false ? 'reserva.huesped_no_cubre_compania' : null;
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

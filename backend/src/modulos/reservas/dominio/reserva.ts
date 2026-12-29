import type { Dinero, Fecha } from '@gesthor/dominio';
import type { Cancelacion } from './cancelacion';
import type { Cierre } from './cierre';
import type { Grupo } from './grupo';
import type { Llegada } from './llegada';
import type { Noches } from './noches';

/** Lo que se pide al reservar: una habitación de un tipo, para unas noches y unas personas (#80). */
export interface DatosReserva extends Noches {
  readonly tipoId: string;
  readonly personas: number;
  /** null: no autorizó el uso de sus datos (ADR-0015). La reserva se reconoce por su número. */
  readonly huespedId: string | null;
  /** null: tarifa normal (#79). */
  readonly planId: string | null;
  /** Por cuál empresa o agencia viene (#92); null: por ninguna. No se deduce de la ficha del huésped. */
  readonly companiaId: string | null;
}

export interface NocheVendida {
  readonly fecha: Fecha;
  readonly precio: Dinero;
}

export interface Reserva extends DatosReserva {
  readonly reservaId: string;
  /** El que se dicta por teléfono: consecutivo por sede, desde 1001. */
  readonly numero: number;
  readonly total: Dinero;
  /** Se vendió con un plan no reembolsable: no cambia después. */
  readonly noReembolsable: boolean;
  /** null: es una reserva suelta (#93). */
  readonly grupo: Grupo | null;
  /** null: sigue en pie. */
  readonly cancelacion: Cancelacion | null;
  /** null: no ha llegado (#98). */
  readonly llegada: Llegada | null;
  /** null: no ha hecho el check-out (#102). */
  readonly cierre: Cierre | null;
}

/** Desde que llega, quien se registró; puede no ser a nombre de quien se reservó. */
export const quienSeAloja = ({
  huespedId,
  llegada,
}: Pick<Reserva, 'huespedId' | 'llegada'>): string | null =>
  llegada ? llegada.huespedId : huespedId;

/** El mismo pedido enviado otra vez (un reintento), y no otro que usa su id. */
export const mismaReserva = (reserva: Reserva, pedida: DatosReserva, total: string): boolean =>
  reserva.tipoId === pedida.tipoId &&
  reserva.entrada === pedida.entrada &&
  reserva.salida === pedida.salida &&
  reserva.personas === pedida.personas &&
  reserva.huespedId === pedida.huespedId &&
  reserva.planId === pedida.planId &&
  reserva.companiaId === pedida.companiaId &&
  reserva.total.aTexto() === total;

/** En un grupo, a nombre de quién y por quién se factura se sabe por el grupo. */
export const SIN_HUESPED_NI_EMPRESA = { huespedId: null, companiaId: null } as const;

import { type Fecha, sumarDias } from '@gesthor/dominio';

/** Lo que aquí hace falta de una reserva del calendario. La noche de la salida no se ocupa. */
export interface Estadia {
  readonly reservaId: string;
  readonly numero: number;
  /** null: se reservó sin sus datos. */
  readonly huesped: string | null;
  readonly grupo: {
    readonly grupoId: string;
    readonly numero: number;
    readonly responsable: string | null;
  } | null;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly personas: number;
  /** El tipo que se le vendió, solo si no es el de la habitación. */
  readonly tipoVendidoId: string | null;
  /** Ya hizo su check-in (#98). */
  readonly alojado: boolean;
  /** Ya hizo el check-out (#102). */
  readonly yaSalio: boolean;
}
export interface Habitacion {
  readonly habitacionId: string;
  readonly numero: string;
  readonly tipoId: string;
  /** Cómo está hoy; null: ya no se vende y solo se ve porque tiene reservas. */
  readonly estado: 'sucia' | 'limpia' | 'inspeccionada' | 'fuera-de-servicio' | null;
  readonly estadias: readonly Estadia[];
}

/**
 * Si la habitación está para entregar. `por-confirmar`: dice limpia, pero hoy sale otro huésped de ahí y nadie ha hecho
 * su check-out: la marca puede ser de antes de que saliera.
 */
export type Preparacion =
  'lista' | 'por-confirmar' | 'por-limpiar' | 'fuera-de-servicio' | 'retirada';

/** Una reserva y la habitación donde está. */
export interface Movimiento {
  readonly estadia: Estadia;
  readonly habitacion: Habitacion;
}
export interface Llegada extends Movimiento {
  readonly preparacion: Preparacion;
  /** Hoy sale otro huésped de ahí: puede seguir ocupada. */
  readonly saleOtro: boolean;
}
export interface Salida extends Movimiento {
  /** Hoy mismo la recibe otro huésped. */
  readonly llegaOtro: boolean;
}

export interface Turno {
  readonly llegan: readonly Llegada[];
  readonly salen: readonly Salida[];
  /** Entraban ayer y nadie anotó que llegaran: siguen ocupando la habitación. */
  readonly llegabanAyer: readonly Movimiento[];
}

function preparacionDe(estado: Habitacion['estado'], saleOtro: boolean): Preparacion {
  switch (estado) {
    case null:
      return 'retirada';
    case 'fuera-de-servicio':
      return 'fuera-de-servicio';
    case 'sucia':
      return 'por-limpiar';
    case 'limpia':
    case 'inspeccionada':
      return saleOtro ? 'por-confirmar' : 'lista';
  }
}

/** Quién llega, quién sale y quién debía haber llegado ayer, en el orden de las habitaciones: así no salta de sitio. */
export function turnoDe({
  hoy,
  habitaciones,
}: {
  readonly hoy: Fecha;
  readonly habitaciones: readonly Habitacion[];
}): Turno {
  const ayer = sumarDias(hoy, -1);
  const cuando = (cumple: (estadia: Estadia) => boolean): readonly Movimiento[] =>
    habitaciones.flatMap((habitacion) =>
      habitacion.estadias.filter(cumple).map((estadia) => ({ estadia, habitacion })),
    );
  return {
    llegan: cuando((e) => e.entrada === hoy).map((m) => {
      const saleOtro = m.habitacion.estadias.some((e) => e.salida === hoy && !e.yaSalio);
      return { ...m, saleOtro, preparacion: preparacionDe(m.habitacion.estado, saleOtro) };
    }),
    salen: cuando((e) => e.salida === hoy).map((m) => ({
      ...m,
      llegaOtro: m.habitacion.estadias.some((e) => e.entrada === hoy),
    })),
    llegabanAyer: cuando((e) => e.entrada === ayer && !e.alojado),
  };
}

export const LISTAS = ['llegan', 'salen', 'ayer'] as const;
export type Lista = (typeof LISTAS)[number];

/** En el celular se ve una lista a la vez; la de llegadas no se escribe en la dirección. */
export interface VistaLlegadas {
  readonly ver?: Exclude<Lista, 'llegan'>;
}
export const leerVistaLlegadas = ({ ver }: Readonly<Record<string, unknown>>): VistaLlegadas =>
  ver === 'salen' || ver === 'ayer' ? { ver } : {};

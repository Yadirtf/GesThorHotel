import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { EstadoDelDia } from '../../dominio/estado-del-dia';
import type { Habitacion, Piso, TipoHabitacion } from '../../dominio/inventario';

export interface TipoVendible {
  readonly tipoId: string;
  readonly nombre: string;
  /** Cuántas personas caben en cada una. */
  readonly capacidad: number;
  /** Ids de sus habitaciones activas, sin orden; nunca vacío. */
  readonly habitaciones: readonly string[];
}

/** Una habitación activa y cuántas personas caben en ella. */
export interface HabitacionActiva extends Pick<Habitacion, 'numero' | 'tipoId'> {
  readonly capacidad: number;
}

export interface MarcaDelDia {
  readonly estado: EstadoDelDia;
  /** null: de antes de que se anotara la hora. */
  readonly marcadaEn: Date | null;
}

export interface HabitacionDelPlano extends Pick<
  Habitacion,
  'habitacionId' | 'numero' | 'pisoId' | 'tipoId'
> {
  /** Cómo está hoy; null si está fuera del inventario. */
  readonly estado: EstadoDelDia | null;
}

/** Todo lo que hay en la sede, en el orden en que se lee: pisos y habitaciones por número, tipos por nombre. */
export interface PlanoSede {
  readonly pisos: readonly Piso[];
  readonly tipos: readonly Pick<TipoHabitacion, 'tipoId' | 'nombre' | 'capacidad'>[];
  readonly habitaciones: readonly HabitacionDelPlano[];
}

/**
 * Lo que otro módulo puede vender en la sede activa (#73). Corre en la transacción de quien llama (ADR-0014) y solo
 * mira el inventario: qué noches están ocupadas es de reservas.
 */
export interface HabitacionesVendibles {
  /** Tipos con alguna habitación activa, por nombre. */
  activas(tx: TransaccionAbierta): Promise<readonly TipoVendible[]>;
  /**
   * Habitaciones activas de esos tipos, en orden de número (2 antes que 10). Hasta que la transacción termine nadie
   * las desactiva, elimina ni cambia de tipo. Un tipo ajeno, que no existe o sin ninguna no está en la respuesta.
   */
  retenerActivas(
    tx: TransaccionAbierta,
    tipoIds: readonly string[],
  ): Promise<ReadonlyMap<string, readonly string[]>>;
  /** Esa habitación, o null si está inactiva, es de otra sede o no existe (#85). */
  activa(tx: TransaccionAbierta, habitacionId: string): Promise<HabitacionActiva | null>;
  /** Lo mismo, y hasta que la transacción termine nadie la desactiva, elimina ni cambia de tipo. */
  retenerActiva(tx: TransaccionAbierta, habitacionId: string): Promise<HabitacionActiva | null>;
  /** Nadie las marca, vende, desactiva ni cambia de tipo hasta terminar (#103). Siempre en el mismo orden. */
  retener(tx: TransaccionAbierta, habitacionIds: readonly string[]): Promise<void>;
  /** El número de esa habitación de la sede, también si está inactiva (#98). */
  numero(tx: TransaccionAbierta, habitacionId: string): Promise<string>;
  /** Las que hoy están fuera de servicio (#81): existen, pero hoy no se ofrecen. Al vender, después de retener. */
  fueraDeServicio(tx: TransaccionAbierta): Promise<readonly string[]>;
  /** Cómo están esas y desde cuándo (#98); la que nadie ha marcado no viene. Al entregarla, después de retener. */
  marcas(
    tx: TransaccionAbierta,
    habitacionIds: readonly string[],
  ): Promise<ReadonlyMap<string, MarcaDelDia>>;
  /**
   * Alguien la usó y no se quedó (#98): queda sucia, y si ya lo estaba se anota que se usó otra vez
   * (ADR-0038). null si no estaba limpia. */
  ensuciar(
    tx: TransaccionAbierta,
    habitacionId: string,
  ): Promise<{ readonly numero: string; readonly anterior: EstadoDelDia } | null>;
  /** También las habitaciones fuera del inventario: pueden tener reservas de antes (#85). */
  plano(tx: TransaccionAbierta): Promise<PlanoSede>;
}

export const HABITACIONES_VENDIBLES = Symbol('HabitacionesVendibles');

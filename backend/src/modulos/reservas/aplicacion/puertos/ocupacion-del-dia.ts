import type { Fecha } from '@gesthor/dominio';
import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';

/** Alguien durmió ahí la noche anterior y ese día se va, o se queda. */
export type Ocupacion = 'sale' | 'sigue';

/** Dónde durmió alguien, para repartir la limpieza (#89): nunca quién. Corre en la transacción de quien llama (ADR-0025). */
export interface OcupacionDelDia {
  /** Por habitación. Lo dicen las fechas vendidas; si llegó de verdad lo dirá el check-in (#98). */
  leer(tx: TransaccionAbierta, dia: Fecha): Promise<ReadonlyMap<string, Ocupacion>>;
}

export const OCUPACION_DEL_DIA = Symbol('OcupacionDelDia');

import type { Fecha } from '@gesthor/dominio';
import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { Cierre } from '../../dominio/cierre';

/** Cómo quedó la habitación de quien se fue. */
export interface HabitacionQueSeDeja {
  readonly habitacionId: string;
  readonly numero: string;
  /** Cómo estaba si quedó sucia ahora; null: no estaba limpia, o ya la usa otra persona. */
  readonly anterior: string | null;
}

/**
 * Anota que el huésped se fue, o que no se había ido (#102). Corre en la transacción de folios, que es quien sabe si la
 * cuenta está en cero, y con el turno de `CuentaDeReserva.retener` ya tomado (ADR-0035).
 */
export interface CierreDeEstadia {
  /** De qué reserva de la sede es esa salida, vigente o deshecha. */
  reservaDe(tx: TransaccionAbierta, salidaId: string): Promise<string | null>;
  cerrar(
    tx: TransaccionAbierta,
    reservaId: string,
    salidaId: string,
  ): Promise<HabitacionQueSeDeja & { readonly cierre: Cierre }>;
  /** Se va antes: las noches desde `salida` se quitan y vuelven a la venta. */
  acortar(tx: TransaccionAbierta, reservaId: string, salida: Fecha): Promise<void>;
  /** null: otra persona ya está adentro y no se cambió nada. */
  reabrir(tx: TransaccionAbierta, reservaId: string): Promise<HabitacionQueSeDeja | null>;
}

export const CIERRE_DE_ESTADIA = Symbol('CierreDeEstadia');

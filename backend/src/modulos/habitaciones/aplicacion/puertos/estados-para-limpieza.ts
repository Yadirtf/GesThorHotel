import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { EstadoDelDia } from '../../dominio/estado-del-dia';
import type { Piso } from '../../dominio/inventario';

/** Una habitación activa como está ahora. */
export interface HabitacionDeHoy {
  readonly habitacionId: string;
  readonly numero: string;
  readonly pisoId: string | null;
  readonly estado: EstadoDelDia;
  /** Cuándo cambió su estado por última vez; null si no se sabe. */
  readonly marcadaEn: Date | null;
  /** El cambio que la dejó así; null si nunca se ha marcado. Es otro en cada uso, aunque siga sucia (ADR-0038). */
  readonly cambioId: string | null;
}

/** El estado del día para repartir la limpieza (#89). Corre en la transacción de quien llama (ADR-0025). */
export interface EstadosParaLimpieza {
  /** Las activas de la sede y sus pisos, en el orden en que se recorren. */
  tablero(tx: TransaccionAbierta): Promise<{
    readonly pisos: readonly Piso[];
    readonly habitaciones: readonly HabitacionDeHoy[];
  }>;
  /** De esas, las que siguen activas: nadie más las marca, desactiva ni vende hasta terminar. */
  retener(tx: TransaccionAbierta, ids: readonly string[]): Promise<readonly HabitacionDeHoy[]>;
  /** Solo con ellas retenidas. Sin `cambioId`, la base le pone uno a cada una. */
  guardar(
    tx: TransaccionAbierta,
    ids: readonly string[],
    estado: EstadoDelDia,
    cambioId?: string,
  ): Promise<void>;
}

export const ESTADOS_PARA_LIMPIEZA = Symbol('EstadosParaLimpieza');

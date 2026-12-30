import type { Dinero, Fecha } from '@gesthor/dominio';
import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Debía llegar y nadie anotó si llegó. */
export interface LlegadaPendiente {
  readonly reservaId: string;
  readonly habitacionId: string;
  readonly entrada: Fecha;
  /** null: pasaron más de siete días y ya no se puede marcar que no llegó; anotar que sí llegó, todavía. */
  readonly noLlego: {
    /** Lo que corresponde cobrar si se marca ahora. */
    readonly penalidad: Dinero;
    /** El último día para marcarlo. */
    readonly hastaCuando: Fecha;
  } | null;
}

/** Debía irse y no tiene check-out. */
export interface SalidaPendiente {
  readonly reservaId: string;
  readonly habitacionId: string;
}

export interface Pendientes<T> {
  readonly primeras: readonly T[];
  /** Todas, aunque no quepan. */
  readonly cuantas: number;
}

export interface MarcaNoLlego {
  readonly reservaId: string;
  /** Lo que se vio al decidir: se compara y no se guarda. */
  readonly penalidadVista: string;
  /** Queda en el hecho: algo hacía pensar que sí llegó. */
  readonly conSenales: boolean;
}

export interface RastroDeLlegada {
  readonly reservaId: string;
  readonly entrada: Fecha;
  /** Se anotó que llegó y se deshizo. */
  readonly llegadaDeshecha: boolean;
}

/** Lo que las reservas dejan sin resolver al cerrar el día (#109). Corre en la transacción de quien llama (ADR-0042). */
export interface PendientesDelDia {
  /** Hasta que la transacción termine nadie vende, cancela, recibe ni despide en la sede. */
  retener(tx: TransaccionAbierta, contexto: ContextoEmpresa): Promise<void>;
  /**
   * Con entrada o salida hasta ese día. Primero las llegadas que antes se vencen, al final las vencidas; y las salidas
   * más recientes.
   */
  leer(
    tx: TransaccionAbierta,
    hasta: Fecha,
    ahora: Date,
    maximo: number,
  ): Promise<{
    readonly llegadas: Pendientes<LlegadaPendiente>;
    readonly salidas: Pendientes<SalidaPendiente>;
  }>;
  rastros(
    tx: TransaccionAbierta,
    reservaIds: readonly string[],
  ): Promise<readonly RastroDeLlegada[]>;
  /**
   * Con las mismas reglas de marcar una sola (ADR-0017), después de retener. Todas o ninguna: false si alguna ya no se
   * puede o cuesta otra cosa, y entonces no escribió nada. La que ya estaba marcada se salta.
   */
  marcarNoLlegaron(
    tx: TransaccionAbierta,
    marcas: readonly MarcaNoLlego[],
    hasta: Fecha,
    ahora: Date,
  ): Promise<boolean>;
  /** Si todas esas ya están marcadas como que no llegaron. */
  yaMarcadas(tx: TransaccionAbierta, reservaIds: readonly string[]): Promise<boolean>;
}

export const PENDIENTES_DEL_DIA = Symbol('PendientesDelDia');

import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';

export interface PermisoDeFirma {
  /** Nombres y apellidos de hoy. */
  readonly nombre: string;
  readonly autoriza: boolean;
  /** Si el texto que aceptó incluye guardar su firma (#98). */
  readonly cubreFirma: boolean;
  readonly numeroAutorizacion: number;
}

/** Quién firma y si se puede guardar su firma, en la transacción de quien llama (ADR-0014). null: no es del hotel. */
export interface PermisosDeFirma {
  leer(tx: TransaccionAbierta, huespedId: string): Promise<PermisoDeFirma | null>;
  /** Lo mismo, y hasta que la transacción termine nadie cambia su nombre ni retira su permiso. */
  retener(tx: TransaccionAbierta, huespedId: string): Promise<PermisoDeFirma | null>;
}

export const PERMISOS_DE_FIRMA = Symbol('PermisosDeFirma');

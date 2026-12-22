import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';

/** Si la sede activa puede recibir reservas (#80). Corre en la transacción de quien llama (ADR-0014). */
export interface SedeVendible {
  /** false si está desactivada. Si está activa, nadie la desactiva hasta que la transacción termine. */
  retenerActiva(tx: TransaccionAbierta): Promise<boolean>;
}

export const SEDE_VENDIBLE = Symbol('SedeVendible');

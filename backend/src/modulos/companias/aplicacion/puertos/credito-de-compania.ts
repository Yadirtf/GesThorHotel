import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Credito } from '../../dominio/credito';
import type { CompaniaOfrecida } from './companias-breves';

export interface CompaniaConCredito extends CompaniaOfrecida {
  /** null: paga al salir. */
  readonly credito: Credito | null;
}

/** Cuánto se le fía a una compañía (#101). Solo para quien le cobra o le pasa una cuenta: recepción no lo ve. */
export interface CreditoDeCompania {
  leer(contexto: ContextoEmpresa, companiaId: string): Promise<CompaniaConCredito | null>;
  /**
   * Dentro de la transacción de otro módulo (ADR-0014): hasta terminar, nadie más le pasa una cuenta, cambia su crédito
   * ni la archiva. Se toma después de los turnos de la sede, nunca antes.
   */
  retener(tx: TransaccionAbierta, companiaId: string): Promise<CompaniaConCredito | null>;
}

export const CREDITO_DE_COMPANIA = Symbol('CreditoDeCompania');

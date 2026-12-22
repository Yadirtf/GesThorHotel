import type { CodigoModulo } from '@gesthor/catalogo';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Movimiento } from '../../dominio/movimiento';

export interface MovimientoDeSede extends Movimiento {
  readonly sedeId: string;
}

export interface LectorDerechos {
  /** Movimientos de esos módulos en las sedes del contexto, en orden de registro. Nunca escribe. */
  leer(
    contexto: ContextoEmpresa,
    modulos: readonly CodigoModulo[],
  ): Promise<readonly MovimientoDeSede[]>;
}

export const LECTOR_DERECHOS = Symbol('LectorDerechos');

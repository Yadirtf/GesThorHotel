import type { CodigoModulo } from '@gesthor/catalogo';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { OrigenDerecho } from '../../dominio/movimiento';

/** Un cambio de la bitácora como se le cuenta a quien administra la plataforma: con su motivo. */
export interface CambioDeModulo {
  readonly sedeId: string;
  readonly modulo: CodigoModulo;
  readonly tipo: 'otorgar' | 'revocar';
  readonly origen: OrigenDerecho;
  /** null: no vence, o es un corte. */
  readonly venceEn: Date | null;
  /** null: lo encendió un pago. */
  readonly motivo: string | null;
  readonly registradoEn: Date;
}

export interface HistorialDerechos {
  /** Los últimos de las sedes del contexto, primero el más nuevo. Lleva motivos: no es para una ruta del hotel. */
  ultimos(contexto: ContextoEmpresa, cuantos: number): Promise<readonly CambioDeModulo[]>;
}

export const HISTORIAL_DERECHOS = Symbol('HistorialDerechos');

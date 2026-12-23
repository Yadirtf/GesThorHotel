import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { ErrorDerecho } from '../dominio/errores-derecho';
import type { MovimientoNuevo } from '../dominio/movimiento';
import type { CambiarDerechos } from './cambiar-derechos';

export interface DerechosDeUnPago {
  readonly modulos: readonly string[];
  readonly pagoRef: string;
  readonly desde: Date;
  readonly venceEn: Date;
  readonly catalogoVersion: string;
}

/**
 * Lo que un pago enciende y su devolución apaga, en la sede activa del contexto (#82). Solo lo usa el módulo de cobros,
 * que lee la orden de la base: quien lo llama responde de que el pago es real.
 */
export class DerechosDePago {
  constructor(private readonly derechos: CambiarDerechos) {}

  otorgar(
    contexto: ContextoEmpresa,
    { catalogoVersion, ...pagado }: DerechosDeUnPago,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.derechos.encender(contexto, { ...pagado, origen: 'suscripcion' }, catalogoVersion);
  }

  retirar(
    contexto: ContextoEmpresa,
    pagoRef: string,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.derechos.retirarPago(contexto, pagoRef);
  }
}

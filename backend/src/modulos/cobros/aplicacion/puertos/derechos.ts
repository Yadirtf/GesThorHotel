import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Por qué no se pudo, para quien opera la plataforma. */
interface Rechazo {
  readonly mensaje: string;
}

/** Lo que un pago enciende en la sede activa del contexto. */
export interface DerechosPagados {
  readonly modulos: readonly string[];
  readonly pagoRef: string;
  readonly desde: Date;
  readonly venceEn: Date;
  /** Con el catálogo que se contrató: lo que se retire después no le quita nada a quien ya pagó. */
  readonly catalogoVersion: string;
}

/** Los módulos de una sede, en el módulo de suscripciones. Repetir cualquiera de los dos no cambia nada. */
export interface Derechos {
  otorgar(
    contexto: ContextoEmpresa,
    pagados: DerechosPagados,
  ): Promise<Resultado<unknown, Rechazo>>;
  retirar(contexto: ContextoEmpresa, pagoRef: string): Promise<Resultado<unknown, Rechazo>>;
}

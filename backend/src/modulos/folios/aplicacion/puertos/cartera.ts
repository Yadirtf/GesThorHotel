import type { Dinero } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Medio } from '../../dominio/movimiento';
import type { MotivoPagoCompania, MotivoRetencion, Retencion } from '../../dominio/pago-compania';
import type { MotivoDeTraslado } from '../../dominio/traslado';

/** Por dónde va la lista: del más nuevo al más antiguo. */
export interface PosicionCartera {
  readonly registradoEn: Date;
  readonly id: string;
}

interface Anotado<M> extends PosicionCartera {
  readonly sedeId: string;
  readonly monto: Dinero;
  /** La cuenta de quien lo anotó. */
  readonly registradoPor: string;
  readonly deshecho: { readonly en: Date; readonly por: string; readonly motivo: M } | null;
}

/** Una cuenta que se le pasó. */
export interface CuentaPasada extends Anotado<MotivoDeTraslado> {
  readonly clase: 'cuenta';
  readonly reservaId: string;
  readonly cuenta: number;
}
/** Dinero que entregó, o un impuesto que retuvo. */
export type LoPagado =
  | (Anotado<MotivoPagoCompania> & {
      readonly clase: 'pago';
      readonly medio: Medio;
      /** Entró a una caja de quien pregunta: quizá deba anularlo otra persona (#97). */
      readonly enSuCaja: boolean;
    })
  | (Anotado<MotivoRetencion> & { readonly clase: 'retencion'; readonly retencion: Retencion });
/** Lo que le suma o le resta a lo que debe una empresa, en la sede en que fue. */
export type RenglonDeCartera = CuentaPasada | LoPagado;

export interface SaldoDeCompania {
  readonly companiaId: string;
  readonly saldo: Dinero;
}

/** Lo que las empresas le deben al hotel (#101), en las sedes del contexto. */
export interface LectorDeCartera {
  /** De la que más debe a la que menos; al final, las que ya quedaron en cero. */
  saldos(contexto: ContextoEmpresa, maximo: number): Promise<readonly SaldoDeCompania[]>;
  /** Del más nuevo al más antiguo, y lo que suma en esas sedes y en todas las del hotel. */
  deCompania(
    contexto: ContextoEmpresa,
    companiaId: string,
    pagina: { readonly despuesDe: PosicionCartera | null; readonly cuantos: number },
  ): Promise<{
    readonly renglones: readonly RenglonDeCartera[];
    readonly saldo: Dinero;
    /** Lo que se le puede cobrar aquí: solo en la sede activa. */
    readonly saldoEnSede: Dinero;
    readonly saldoDelHotel: Dinero;
  }>;
}

export const LECTOR_CARTERA = Symbol('LectorDeCartera');

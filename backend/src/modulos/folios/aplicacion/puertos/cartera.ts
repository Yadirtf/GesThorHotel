import type { Dinero } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { MotivoDeTraslado } from '../../dominio/traslado';

export interface PosicionTraslado {
  readonly registradoEn: Date;
  readonly id: string;
}

/** Una cuenta que se le pasó, en la sede en que fue. */
export interface RenglonDeCartera extends PosicionTraslado {
  readonly sedeId: string;
  readonly reservaId: string;
  readonly cuenta: number;
  readonly monto: Dinero;
  /** La cuenta de quien la pasó. */
  readonly registradoPor: string;
  readonly deshecho: {
    readonly en: Date;
    readonly por: string;
    readonly motivo: MotivoDeTraslado;
  } | null;
}

export interface SaldoDeCompania {
  readonly companiaId: string;
  readonly saldo: Dinero;
}

/** Lo que las empresas le deben al hotel (#101), en las sedes del contexto. */
export interface LectorDeCartera {
  /** Las que deben algo, de la que más debe a la que menos. */
  saldos(contexto: ContextoEmpresa, maximo: number): Promise<readonly SaldoDeCompania[]>;
  /** Del más nuevo al más antiguo, y lo que suma en esas sedes y en todas las del hotel. */
  deCompania(
    contexto: ContextoEmpresa,
    companiaId: string,
    pagina: { readonly despuesDe: PosicionTraslado | null; readonly cuantos: number },
  ): Promise<{
    readonly renglones: readonly RenglonDeCartera[];
    readonly saldo: Dinero;
    readonly saldoDelHotel: Dinero;
  }>;
}

export const LECTOR_CARTERA = Symbol('LectorDeCartera');

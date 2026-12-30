import type { Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { CreditoDisponible } from '../../dominio/traslado';

/** Lo que la cuenta necesita saber de una empresa y de una reserva (#101). Lo cumplen los puertos de sus módulos. */
export interface EmpresaQuePaga {
  readonly companiaId: string;
  readonly razonSocial: string;
  /** null para quien da soporte (ADR-0044). */
  readonly nit: string | null;
  readonly archivada: boolean;
}
export type EmpresaFiada = EmpresaQuePaga & { readonly nit: string } & Pick<
    CreditoDisponible,
    'credito'
  >;

export interface LectorDeEmpresa<E extends EmpresaQuePaga> {
  leer(contexto: ContextoEmpresa, companiaId: string): Promise<E | null>;
}

export interface EmpresasQuePagan {
  varias(
    contexto: ContextoEmpresa,
    companiaIds: readonly string[],
  ): Promise<ReadonlyMap<string, EmpresaQuePaga>>;
}

export interface NombresDeEmpresas {
  leer(contexto: ContextoEmpresa, ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

/** Nombra una reserva ante quien la paga, sin decir quién se alojó. */
export interface ReservaPagada {
  readonly numero: number;
  readonly entrada: Fecha;
  readonly salida: Fecha;
}
export interface ReservasPagadas {
  leer(
    contexto: ContextoEmpresa,
    reservaIds: readonly string[],
  ): Promise<ReadonlyMap<string, ReservaPagada>>;
}

/** Si junto a cada huésped se puede decir por cuál empresa viene: lo aceptó y no lo ha retirado. */
export interface PermisosDeHuespedes {
  leer(
    contexto: ContextoEmpresa,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, { readonly cubreCompania: boolean }>>;
}

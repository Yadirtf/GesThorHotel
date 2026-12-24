import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** La empresa o agencia por la que viene, como se muestra en su ficha. */
export interface CompaniaDelHuesped {
  readonly companiaId: string;
  readonly nit: string;
  readonly razonSocial: string;
  /** El hotel ya no la usa. Quien ya la tenía la conserva. */
  readonly archivada: boolean;
}

/** null si no es del hotel. */
export type LeerCompania = (
  contexto: ContextoEmpresa,
  companiaId: string,
) => Promise<CompaniaDelHuesped | null>;

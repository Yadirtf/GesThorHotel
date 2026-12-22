import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** La empresa como responsable de los datos de sus huéspedes (#72). Lo usan otros módulos. */
export interface EmpresaResponsable {
  leer(contexto: ContextoEmpresa): Promise<{ readonly razonSocial: string; readonly nit: string }>;
}

export const EMPRESA_RESPONSABLE = Symbol('EmpresaResponsable');

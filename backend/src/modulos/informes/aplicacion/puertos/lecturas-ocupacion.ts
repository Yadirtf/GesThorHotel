import type { Dinero } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Lecturas } from '../../dominio/ocupacion';
import type { Periodo } from '../../../../compartido/dominio/periodo-de-informe';

/** Lo que cada módulo sabe de esos días en la sede activa. La composición los reúne: este módulo no tiene tablas. */
export interface LecturasOcupacion {
  leer(
    contexto: ContextoEmpresa,
    periodo: Periodo,
  ): Promise<Lecturas & { readonly cobrosPorCancelar: Dinero }>;
}

export const LECTURAS_OCUPACION = Symbol('LecturasOcupacion');

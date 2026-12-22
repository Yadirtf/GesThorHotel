import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Razón social y NIT de la empresa de la sesión, para otros módulos: los usa huéspedes (#72, ADR-0015). */
export interface DatosLegalesEmpresa {
  leer(contexto: ContextoEmpresa): Promise<{ readonly razonSocial: string; readonly nit: string }>;
}

export const DATOS_LEGALES_EMPRESA = Symbol('DatosLegalesEmpresa');

import type { CodigoModulo } from '@gesthor/catalogo';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

export type EstadoModuloSede = 'activo' | 'solo-lectura' | 'sin-contratar';

/** Qué módulos tienen encendidos las sedes del contexto, en una sola lectura. Lo responde suscripciones (ADR-0011). */
export interface ModulosDeSede {
  ejecutar(
    contexto: ContextoEmpresa,
    modulos: readonly CodigoModulo[],
  ): Promise<(sedeId: string, modulo: CodigoModulo) => EstadoModuloSede>;
}

export const MODULOS_DE_SEDE = Symbol('ModulosDeSede');

import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { Busqueda } from '../../dominio/busqueda';
import type { Compania } from '../../dominio/compania';
import type { ErrorCompanias } from '../../dominio/errores-companias';

export type CompaniaNueva = Omit<Compania, 'archivada' | 'version'>;

/** Lo que se puede hacer dentro de una transacción. */
export interface CambiosCompanias {
  /** Con la fila bloqueada: dos cambios a la misma van uno tras otro. */
  leer(companiaId: string): Promise<Compania | null>;
  porNit(nit: string): Promise<Compania | null>;
  /** Contando las archivadas. */
  cuantas(): Promise<number>;
  /** false si ya había una con ese id o ese NIT. */
  crear(compania: CompaniaNueva): Promise<boolean>;
  /** Guarda sus datos y si está archivada, y sube la versión. */
  guardar(compania: Compania): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

/** Las compañías del hotel: valen para todas sus sedes. */
export interface RepositorioCompanias {
  leer(contexto: ContextoEmpresa, companiaId: string): Promise<Compania | null>;
  /** En orden alfabético, y si el hotel tiene alguna archivada. */
  buscar(
    contexto: ContextoEmpresa,
    busqueda: Busqueda & { readonly archivadas: boolean },
    maximo: number,
  ): Promise<{ readonly halladas: readonly Compania[]; readonly hayArchivadas: boolean }>;
  /** El trabajo decide sus errores antes de escribir; si lanza, no queda nada. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosCompanias) => Promise<Resultado<T, ErrorCompanias>>,
  ): Promise<Resultado<T, ErrorCompanias>>;
}

export const REPOSITORIO_COMPANIAS = Symbol('RepositorioCompanias');

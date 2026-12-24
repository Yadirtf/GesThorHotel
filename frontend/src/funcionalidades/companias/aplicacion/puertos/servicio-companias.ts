import type { Resultado } from '@gesthor/dominio';

import type {
  Busqueda,
  Compania,
  CompaniasEncontradas,
  ErrorCompanias,
  Opciones,
} from '../../dominio/companias';
import type { DatosCompania } from '../../dominio/validar-compania';

type R<T> = Promise<Resultado<T, ErrorCompanias>>;

/** Las empresas y agencias del hotel en la API (#92). Son de toda la cadena, no de una sede. */
export interface ServicioCompanias {
  readonly buscar: (busqueda: Busqueda) => R<CompaniasEncontradas>;
  /** Las que se pueden elegir para un huésped: activas, solo su nombre y su NIT. */
  readonly opciones: (texto: string) => R<Opciones>;
  readonly leer: (companiaId: string) => R<Compania>;
  readonly registrar: (
    compania: DatosCompania & { readonly companiaId: string; readonly nit: string },
  ) => R<Compania>;
  readonly editar: (
    companiaId: string,
    cambios: Partial<DatosCompania> & { readonly version: number },
  ) => R<Compania>;
  readonly archivar: (companiaId: string) => R<void>;
  readonly reactivar: (companiaId: string) => R<void>;
}

import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { ErrorImportacion, Fallo } from '../../dominio/errores-importacion';
import type { FilaImportada, Importacion } from '../../dominio/importacion';
import type { Inventario } from '../../dominio/inventario';
import type { CambiosInventario } from './inventario';

type Terminada = { readonly creadas: number } | { readonly fallos: readonly Fallo[] };

/** Escrituras con el inventario de la sede bloqueado: lo mismo que puede un cambio normal, y las cargas. */
export interface CambiosImportacion extends Pick<
  CambiosInventario,
  'crearPisos' | 'crearHabitaciones' | 'registrar'
> {
  /** La que ya tiene ese id, y si traía estas mismas filas. */
  buscar(
    importacionId: string,
    filas: readonly FilaImportada[],
  ): Promise<{ readonly importacion: Importacion; readonly mismasFilas: boolean } | null>;
  /** La que espera turno en la sede: hay una como máximo. */
  pendiente(): Promise<Importacion | null>;
  guardar(
    importacion: Pick<Importacion, 'importacionId' | 'creadaEn'>,
    filas: readonly FilaImportada[],
  ): Promise<void>;
  /** Las filas de una que sigue pendiente; null si no existe o ya terminó. */
  porProcesar(
    importacionId: string,
  ): Promise<{ readonly filas: readonly FilaImportada[]; readonly creadaEn: Date } | null>;
  terminar(importacionId: string, resultado: Terminada): Promise<void>;
  retirarViejas(antesDe: Date): Promise<void>;
}

export interface RepositorioImportaciones {
  leer(contexto: ContextoEmpresa, importacionId: string): Promise<Importacion | null>;
  /** La más reciente de la sede desde ese momento. */
  ultima(contexto: ContextoEmpresa, desde: Date): Promise<Importacion | null>;
  /** Toma el mismo turno que los demás cambios del inventario (#65). Si falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (
      cambios: CambiosImportacion,
      actual: Inventario,
    ) => Promise<Resultado<T, ErrorImportacion>>,
  ): Promise<Resultado<T, ErrorImportacion>>;
}

export const REPOSITORIO_IMPORTACIONES = Symbol('RepositorioImportaciones');

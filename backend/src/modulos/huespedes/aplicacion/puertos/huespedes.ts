import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { AutorizacionNueva } from '../../dominio/autorizacion';
import type { ErrorHuespedes } from '../../dominio/errores-huespedes';
import type { Huesped } from '../../dominio/huesped';
import type { Responsable } from '../../dominio/responsable';

export type HuespedNuevo = Omit<Huesped, 'version' | 'autorizacion' | 'companiaId'>;

/** Lo que se puede hacer dentro de una transacción. */
export interface CambiosHuespedes {
  /** El responsable vigente. */
  responsable(): Promise<Responsable | null>;
  definirResponsable(responsable: Responsable): Promise<void>;
  /** Con la fila bloqueada: dos cambios al mismo huésped van uno tras otro. */
  leer(huespedId: string): Promise<Huesped | null>;
  /** Si otra ficha ya tiene una de esas huellas. Nadie más puede tomar ese documento hasta terminar. */
  esDeOtro(indices: readonly Uint8Array[], huespedId: string): Promise<boolean>;
  /** Crea el perfil. false si ya había uno con ese id o ese documento. */
  crear(huesped: HuespedNuevo): Promise<boolean>;
  autorizar(huespedId: string, autorizacion: AutorizacionNueva): Promise<void>;
  /** Guarda los datos y sube la versión. */
  actualizar(huesped: HuespedNuevo): Promise<void>;
  /** Pone o quita su empresa y sube la versión. */
  asociar(huespedId: string, companiaId: string | null): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface CriterioBusqueda {
  /** Huellas de los documentos que podría ser, con cada llave en uso. */
  readonly indices: readonly Uint8Array[];
  readonly telefono: string | null;
}

/** Huéspedes de la empresa: los de todas sus sedes. */
export interface RepositorioHuespedes {
  responsable(contexto: ContextoEmpresa): Promise<Responsable | null>;
  leer(contexto: ContextoEmpresa, huespedId: string): Promise<Huesped | null>;
  buscar(
    contexto: ContextoEmpresa,
    criterio: CriterioBusqueda,
    maximo: number,
  ): Promise<readonly Huesped[]>;
  /** Los que autorizan sus datos y tienen, para cada palabra, una del nombre que empieza así; en orden alfabético. */
  buscarPorNombre(
    contexto: ContextoEmpresa,
    palabras: readonly string[],
    maximo: number,
  ): Promise<readonly Huesped[]>;
  /** El trabajo decide sus errores antes de escribir; si lanza, no queda nada. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosHuespedes) => Promise<Resultado<T, ErrorHuespedes>>,
  ): Promise<Resultado<T, ErrorHuespedes>>;
}

export const REPOSITORIO_HUESPEDES = Symbol('RepositorioHuespedes');

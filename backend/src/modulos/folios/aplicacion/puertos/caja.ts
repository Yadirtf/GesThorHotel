import type { Dinero, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { RenglonArqueo } from '../../dominio/arqueo';
import type { ErrorCaja } from '../../dominio/errores-caja';
import type { TurnoCaja, TurnoConRecibido } from '../../dominio/turno-caja';

/** Con el turno de las cuentas de la sede: hasta terminar, nadie cobra ni anula en ella. */
export interface CambiosCaja {
  /** El de ese id en la sede, sea de quien sea. */
  turno(id: string): Promise<TurnoConRecibido | null>;
  /** El que esa cuenta tiene abierto en la sede. */
  abierto(cuentaId: string): Promise<TurnoCaja | null>;
  /** A nombre de quien pide, con la hora de la base. */
  abrir(id: string, base: Dinero): Promise<void>;
  cerrar(id: string, renglones: readonly RenglonArqueo[]): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface PosicionTurno {
  readonly abiertoEn: Date;
  readonly id: string;
}
export interface FiltroTurnos {
  readonly estado: 'abiertas' | 'cerradas';
  /** Solo los de esa cuenta; null: los de todos. */
  readonly de: string | null;
  readonly despuesDe: PosicionTurno | null;
  readonly cuantos: number;
}

export interface RepositorioCaja {
  /** Los abiertos de la sede: primero el de quien pregunta, y los demás del más antiguo al más nuevo. */
  abiertos(contexto: ContextoEmpresa, cuantos: number): Promise<readonly TurnoCaja[]>;
  /** Del más nuevo al más antiguo. */
  listar(contexto: ContextoEmpresa, filtro: FiltroTurnos): Promise<readonly TurnoConRecibido[]>;
  uno(contexto: ContextoEmpresa, id: string): Promise<TurnoConRecibido | null>;
  /** Si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosCaja) => Promise<Resultado<T, ErrorCaja>>,
  ): Promise<Resultado<T, ErrorCaja>>;
}

export const REPOSITORIO_CAJA = Symbol('RepositorioCaja');

/** Cómo se llama hoy cada persona del equipo; lo da el módulo de empresas. */
export interface NombresDelEquipo {
  leer(
    contexto: ContextoEmpresa,
    invitaciones: readonly string[],
  ): Promise<{
    readonly personas: readonly {
      readonly miembroId: string;
      readonly cuentaId: string;
      readonly nombre: string;
    }[];
  }>;
}

import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { BloqueoConHabitaciones } from '../../dominio/bloqueo';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { Grupo } from '../../dominio/grupo';
import type { Noches } from '../../dominio/noches';
import type { Reserva } from '../../dominio/reserva';
import type { CambiosReservas } from './reservas';

export interface GrupoConReservas extends Grupo {
  /** Por número, también las canceladas. */
  readonly reservas: readonly Reserva[];
}

/** Lo que hace falta para venderle más. */
export interface GrupoPorVender extends Grupo {
  /** Cuántas reservas no se han cancelado. */
  readonly enPie: number;
}

/** Un grupo que no ha terminado, con lo que sigue en pie o apartado. */
export interface GrupoVigente extends Grupo, Noches {
  /** Las reservadas. */
  readonly habitaciones: number;
  /** Las que siguen apartadas, sin vender. */
  readonly apartadas: number;
}

/** Dentro de la transacción que tiene el turno de reservas de la sede. */
export interface CambiosGrupos extends Pick<
  CambiosReservas,
  'retenerSede' | 'ocupadas' | 'fueraDeServicio' | 'crear'
> {
  leer(grupoId: string): Promise<GrupoPorVender | null>;
  /** Las que ya existan con esos ids, sean o no de un grupo. */
  leerReservas(ids: readonly string[]): Promise<readonly Reserva[]>;
  /** Habitaciones activas de cada tipo, por número, retenidas todas de una vez. */
  retenerActivas(tipoIds: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>>;
  leerBloqueo(bloqueoId: string): Promise<BloqueoConHabitaciones | null>;
  /** Dejan de contar como apartadas. `todas`: al bloqueo no le queda ninguna. Antes de `crear`. */
  confirmarApartadas(
    bloqueoId: string,
    habitacionIds: readonly string[],
    todas: boolean,
  ): Promise<void>;
  /** Con el número que sigue. */
  crearGrupo(grupo: Pick<Grupo, 'grupoId' | 'responsableId'>): Promise<Grupo>;
  /** Todos de una vez: la sede entera espera este turno. */
  registrar(eventos: readonly EventoDominio[]): Promise<void>;
}

export interface RepositorioGrupos {
  leer(contexto: ContextoEmpresa, grupoId: string): Promise<GrupoConReservas | null>;
  /** Con alguna reserva en pie que sale hoy o después, o algo apartado; primero el que entra antes. */
  vigentes(contexto: ContextoEmpresa, hoy: Fecha, maximo: number): Promise<readonly GrupoVigente[]>;
  /** Usa el mismo turno de las ventas; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosGrupos) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}

export const REPOSITORIO_GRUPOS = Symbol('RepositorioGrupos');

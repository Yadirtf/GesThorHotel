import type { Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { Llegada, MarcaDeLimpieza } from '../../dominio/llegada';
import type { Noches } from '../../dominio/noches';
import type { Reserva } from '../../dominio/reserva';
import type { PlanoDeLaSede } from './calendario';

export interface ReservaQueLlega {
  readonly reserva: Reserva;
  readonly habitacionId: string;
  /** Sube con cada cambio, también al llegar y al deshacerlo. */
  readonly version: number;
}

/** Una habitación y desde qué salida hay que volver a limpiarla; null: desde cualquiera. */
export interface PorComprobar {
  readonly habitacionId: string;
  readonly desde: Fecha | null;
}

export interface LecturaDeLlegada {
  deReserva(reservaId: string): Promise<ReservaQueLlega | null>;
  /** Cómo están esas habitaciones; la que nadie ha marcado no viene. */
  marcas(habitacionIds: readonly string[]): Promise<ReadonlyMap<string, MarcaDeLimpieza>>;
  /** En cuáles terminó otra estadía entre `desde` y hoy, o hay alguien adentro. null: todavía no hay reserva, cuentan todas. */
  usadas(
    habitaciones: readonly PorComprobar[],
    reservaId: string | null,
    hoy: Fecha,
  ): Promise<ReadonlySet<string>>;
}

/** Para recibir a alguien: además, a qué otras habitaciones podría pasar. */
export interface LecturaParaPreparar extends LecturaDeLlegada {
  plano(): Promise<PlanoDeLaSede>;
  ocupadas(noches: Noches, hoy: Fecha): Promise<ReadonlySet<string>>;
  /** Donde alguien hizo check-in, sin check-out, y qué día sale. Quien salía antes de `desde` ya no cuenta. */
  adentro(desde: Fecha, hoy: Fecha): Promise<ReadonlyMap<string, Fecha>>;
}

export type LlegadaNueva = Omit<Llegada, 'registradaEn'>;

/** Dentro de la transacción que tiene el turno de reservas de la sede. */
export interface EscrituraDeLlegada extends LecturaDeLlegada {
  /** De qué reserva de la sede es esa llegada, vigente o deshecha. */
  reservaDe(llegadaId: string): Promise<string | null>;
  /** Su número, y nadie la marca ni la desactiva hasta terminar. null: está inactiva. */
  retenerHabitacion(habitacionId: string): Promise<{ readonly numero: string } | null>;
  registrarLlegada(reservaId: string, version: number, llegada: LlegadaNueva): Promise<Llegada>;
  /** Llegó sin dar sus datos y ya los dio. */
  completarHuesped(llegadaId: string, huespedId: string): Promise<void>;
  /** La estadía deja de señalarla; lo que pasó queda anotado. */
  deshacer(reservaId: string, version: number): Promise<void>;
  /** La usó quien al final no se quedó. null si no estaba limpia, aunque igual se anota ese uso. */
  ensuciar(
    habitacionId: string,
  ): Promise<{ readonly numero: string; readonly anterior: string } | null>;
  registrar(evento: EventoDominio): Promise<void>;
}

/** El check-in (#98). */
export interface RepositorioLlegadas {
  leer<T>(contexto: ContextoEmpresa, trabajo: (l: LecturaParaPreparar) => Promise<T>): Promise<T>;
  cambiar<T, E>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeLlegada) => Promise<Resultado<T, E>>,
  ): Promise<Resultado<T, E | ErrorReserva>>;
}

export const REPOSITORIO_LLEGADAS = Symbol('RepositorioLlegadas');

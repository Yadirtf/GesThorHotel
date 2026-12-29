import { type Fecha, fechaEn, type Resultado, sumarDias } from '@gesthor/dominio';

import type { HuespedDeReserva } from './borrador';
import type { HabitacionPosible } from './cambio';
import type { Reserva } from './reserva';

export const ESTADOS_HABITACION = [
  'sucia',
  'limpia',
  'inspeccionada',
  'fuera-de-servicio',
] as const;

/** Dónde se va a alojar. */
export interface HabitacionQueEspera {
  readonly habitacionId: string;
  readonly numero: string;
  /** Cómo está marcada; null: ya no está en el inventario. */
  readonly estado: (typeof ESTADOS_HABITACION)[number] | null;
  /** Está limpia y nadie la usó después: se puede entregar ya. */
  readonly lista: boolean;
}

/** Lo que se mira antes de entregar la llave (#98). */
export interface Preparacion {
  readonly reserva: Reserva;
  readonly version: number;
  /** Quien se aloja o, si no ha llegado, a nombre de quién está. */
  readonly huespedId: string | null;
  readonly habitacion: HabitacionQueEspera;
  /** Listas y libres esas noches, primero las del tipo vendido. */
  readonly otras: readonly HabitacionPosible[];
  readonly hayMas: boolean;
}

export interface PedidoDeLlegada {
  readonly reservaId: string;
  /** Lo genera la app: repetirlo no registra dos veces. */
  readonly llegadaId: string;
  /** null: no autorizó sus datos. */
  readonly huespedId: string | null;
  readonly versionVista: number;
  /** Llegó el día en que entraba y no se anotó. */
  readonly yaEstaba: boolean;
}

export const MOTIVOS_DE_DESHACER = [
  'reserva-equivocada',
  'huesped-equivocado',
  'no-se-quedo',
] as const;
export type MotivoDeDeshacer = (typeof MOTIVOS_DE_DESHACER)[number];

export interface PedidoDeDeshacer {
  readonly reservaId: string;
  readonly llegadaId: string;
  readonly motivo: MotivoDeDeshacer;
}

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no cambió nada. */
export type ErrorLlegada =
  | 'sin-conexion'
  | 'inesperado'
  | 'aun-no'
  | 'ya-paso'
  | 'ya-termino'
  | 'ya-salio'
  | 'no-esta-lista'
  | 'ya-registrada'
  | 'deshecha'
  | 'cambio-entretanto'
  | 'huesped-no-disponible'
  | 'ya-no-activa'
  | 'plazo-para-deshacer'
  | 'saldo-trasladado'
  | 'con-noches-quitadas'
  | 'no-encontrada'
  | 'pide-contrasena'
  | 'sin-permiso'
  | 'muy-seguido';
export type RespuestaLlegada<T> = Promise<Resultado<T, ErrorLlegada>>;

/** Pudo haber quedado: repetirlo no lo hace dos veces. */
export const quedoEnDuda = (error: ErrorLlegada): boolean =>
  error === 'sin-conexion' || error === 'inesperado';

/** La API los da antes de mirar la reserva: no aclaran si el intento anterior quedó. */
export const noAclara = (error: ErrorLlegada): boolean =>
  error === 'muy-seguido' || error === 'sin-permiso' || error === 'pide-contrasena';

export type PasoDeCheckIn = 'hacer' | 'olvidada' | 'ver' | 'hoja';

/** Lo que hay para anotar un check-in que se olvidó: sin él no se puede hacer el check-out (#102). La API usa el mismo. */
export const DIAS_PARA_ANOTARLA = 7;
export const seOlvido = ({ salida, llegada }: Reserva, hoy: Fecha): boolean =>
  !llegada && hoy > salida && hoy <= sumarDias(salida, DIAS_PARA_ANOTARLA);

/** Qué se le ofrece a una reserva: hacer su check-in, anotar el que se olvidó, ver el que tiene, su hoja si ya se fue, o nada. */
export function pasoDeCheckIn(reserva: Reserva, hoy: Fecha): PasoDeCheckIn | null {
  const { entrada, salida, llegada, cancelacion, cierre } = reserva;
  if (cancelacion) return null;
  if (llegada) return cierre || salida < hoy ? 'hoja' : 'ver';
  if (salida < hoy) return seOlvido(reserva, hoy) ? 'olvidada' : null;
  return entrada <= hoy ? 'hacer' : null;
}

/** Lo que se va llenando. */
export interface Recibimiento {
  readonly huesped: HuespedDeReserva | null;
  /** No autoriza sus datos: se aloja sin ellos. */
  readonly sinDatos: boolean;
  /** Entraba otro día: si ya estaba alojado o llega ahora. null: falta decirlo. */
  readonly cuando: 'ya-estaba' | 'hoy' | null;
}

export const recibimientoInicial = (
  { reserva, huespedId }: Preparacion,
  /** La noche en curso: de madrugada, quien entraba ayer apenas está llegando. */
  noche: Fecha,
  /** Ya terminó y nadie lo anotó: solo pudo haberse alojado antes. */
  olvidada: boolean,
): Recibimiento => ({
  huesped: huespedId && reserva.huesped ? { huespedId, nombre: reserva.huesped } : null,
  sinDatos: false,
  cuando: olvidada ? 'ya-estaba' : reserva.entrada < noche ? null : 'hoy',
});

/** A quien ya duerme ahí no se le mira la limpieza. */
export const sePuedeEntregar = ({ habitacion }: Preparacion, { cuando }: Recibimiento): boolean =>
  habitacion.lista || cuando === 'ya-estaba';

export type ErroresRecibimiento = Partial<
  Readonly<Record<'huesped' | 'cuando' | 'habitacion', string>>
>;

/** Lo que falta, en el orden de la pantalla. */
export function validarRecibimiento(
  preparacion: Preparacion,
  recibimiento: Recibimiento,
  registrando: boolean,
): ErroresRecibimiento {
  const { huesped, sinDatos, cuando } = recibimiento;
  return {
    ...(cuando ? {} : { cuando: 'Elige cuándo llegó.' }),
    ...(huesped || sinDatos
      ? {}
      : {
          huesped: registrando
            ? 'Guarda al huésped antes de hacer el check-in.'
            : 'Busca al huésped o sigue sin sus datos.',
        }),
    ...(cuando === null || sePuedeEntregar(preparacion, recibimiento)
      ? {}
      : { habitacion: 'Falta tener lista la habitación.' }),
  };
}

const HORA_MS = 60 * 60_000;
/**
 * Recepción corrige su propio error en la primera hora; después, quien tenga el permiso, hasta la salida. La que se anotó
 * cuando ya había terminado, hasta el día siguiente. La API lo vuelve a mirar.
 */
export function quienDeshace(
  { salida, cierre }: Pick<Reserva, 'salida' | 'cierre'>,
  { registradaEn }: NonNullable<Reserva['llegada']>,
  ahora: number,
  autoriza: boolean,
): 'quien-mira' | 'quien-supervisa' | 'nadie' {
  const enElHotel = (instante: number) => fechaEn(new Date(instante), 'America/Bogota');
  const registrada = Date.parse(registradaEn);
  const anotada = enElHotel(registrada);
  const hasta = anotada > salida ? sumarDias(anotada, 1) : salida;
  if (cierre || enElHotel(ahora) > hasta) return 'nadie';
  return autoriza || ahora - registrada < HORA_MS ? 'quien-mira' : 'quien-supervisa';
}

/** Se alojó, ya es su día de salida y nadie ha hecho el check-out. */
export const tocaSalir = ({ salida, llegada, cierre, cancelacion }: Reserva, hoy: Fecha): boolean =>
  llegada !== null && !cierre && !cancelacion && salida <= hoy;

import { type Dinero, diasEntre, type Fecha, leerFecha, type Resultado } from '@gesthor/dominio';

import { type ErroresFechas, type FechasEscritas, validarFechas } from './estadia';
import type { CostoDeCancelar } from './cancelacion';
import type { Estadia, Reserva } from './reserva';
import type { GrupoDeReserva } from './quien-es';

/** Dónde y cuándo se queda. */
export interface Lugar extends Estadia {
  readonly habitacionId: string;
}

/** Las noches de una reserva, y si ya hizo su check-in (#98). */
interface Ocupada extends Estadia {
  readonly alojado?: boolean;
}

/** Una habitación a la que se podría pasar. */
export interface HabitacionPosible {
  readonly habitacionId: string;
  readonly numero: string;
  readonly tipo: string;
}

/** La reserva que se tocó en el calendario, tal como se veía al tocarla. */
export interface ReservaPorCambiar {
  readonly reservaId: string;
  readonly numero: number;
  readonly huesped: string | null;
  readonly grupo: GrupoDeReserva | null;
  readonly lugar: Lugar & Ocupada;
  readonly habitacion: string;
  readonly version: number;
}

export interface CotizacionDeCambio extends Pick<CostoDeCancelar, 'gratisHasta'> {
  readonly totalAntes: Dinero;
  readonly total: Dinero;
  readonly agregadas: number;
  readonly quitadas: number;
  /** La habitación es de otro tipo que el vendido: el precio no cambia por eso. */
  readonly otroTipo: boolean;
  /** Con esas fechas cancelar ya cuesta: después no se le pueden quitar noches. */
  readonly cancelarCuesta: boolean;
}

export interface PedidoDeCambio {
  readonly reservaId: string;
  readonly lugar: Lugar;
  readonly versionVista: number;
  /** Lo que se le dijo al huésped; null: el total no cambiaba. */
  readonly totalVisto: Dinero | null;
}

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no cambió nada. */
export const ERRORES_CAMBIO = [
  'sin-conexion',
  'inesperado',
  'cambio-entretanto',
  // Antes hubo uno sin respuesta: la que cambió pudo ser esta misma persona.
  'quiza-cambio-tuyo',
  'precio-cambio',
  'ocupada',
  'no-disponible',
  'fuera-de-servicio',
  'no-caben',
  'ya-empezo',
  'ya-termino',
  'ya-salio',
  'ya-no-activa',
  'quitar-cuesta',
  'plan-archivado',
  'estancia-minima',
  'sin-precio',
  'fechas',
  'sede-inactiva',
  'no-encontrada',
  'pide-contrasena',
  'sin-permiso',
  'muy-seguido',
] as const;
export type ErrorCambio = (typeof ERRORES_CAMBIO)[number];
export type RespuestaCambio<T> = Promise<Resultado<T, ErrorCambio>>;

/** Pudo haber quedado: repetirlo no lo hace dos veces. */
export const esDudoso = (error: ErrorCambio): boolean =>
  error === 'sin-conexion' || error === 'inesperado';

const SIN_SALIDA: ReadonlySet<ErrorCambio> = new Set([
  'cambio-entretanto',
  'quiza-cambio-tuyo',
  'ya-termino',
  'ya-salio',
  'ya-no-activa',
  'sede-inactiva',
  'no-encontrada',
  'sin-permiso',
]);
/** Elegir otra habitación u otras fechas no lo arregla. */
export const noTieneArreglo = (error: ErrorCambio): boolean => SIN_SALIDA.has(error);

/** Ya tiene la llave, o durmió ahí al menos una noche: solo se puede quedar más. */
export const yaEmpezo = ({ entrada, alojado = false }: Ocupada, hoy: Fecha): boolean =>
  alojado || entrada < hoy;

/** Las que ya terminaron no se cambian, ni las que ya hicieron el check-out (#102). */
export const seCambia = (
  { salida, yaSalio = false }: Estadia & { readonly yaSalio?: boolean },
  hoy: Fecha,
): boolean => !yaSalio && salida >= hoy;

const DIAS_CON_PIN = 14;
/** Con PIN el calendario muestra solo los días del turno: a las de más adelante no se llega. */
export const seVeEnCalendario = ({ entrada }: Estadia, hoy: Fecha, conPin: boolean): boolean =>
  !conPin || diasEntre(hoy, entrada) < DIAS_CON_PIN;

/** Los errores de las fechas; las que no se tocaron no se revisan. */
export function validarCambio(escritas: FechasEscritas, antes: Ocupada, hoy: Fecha): ErroresFechas {
  if (escritas.entrada === antes.entrada) {
    const salida = leerFecha(escritas.salida);
    if (salida && yaEmpezo(antes, hoy) && salida < antes.salida) {
      return {
        salida:
          'Ya empezó: aquí solo se puede quedar más noches. Si se va hoy, abre su cuenta y toca «Se va hoy».',
      };
    }
    // La entrada de una que ya empezó puede ser de hace días.
    const { salida: error } = validarFechas(escritas, hoy < antes.entrada ? hoy : antes.entrada);
    return error ? { salida: error } : {};
  }
  const entrada = leerFecha(escritas.entrada);
  if (entrada && entrada < hoy) return { entrada: 'Esa entrada ya pasó. Elige otra fecha.' };
  return validarFechas(escritas, hoy);
}

/** El lugar que se pide, o null si no cambia nada o falta algo por corregir. */
export function lugarPedido(
  escritas: FechasEscritas & { readonly habitacionId: string },
  antes: Lugar & Ocupada,
  hoy: Fecha,
): Lugar | null {
  const { habitacionId } = escritas;
  const [entrada, salida] = [leerFecha(escritas.entrada), leerFecha(escritas.salida)];
  if (!entrada || !salida || Object.keys(validarCambio(escritas, antes, hoy)).length > 0) {
    return null;
  }
  const igual =
    habitacionId === antes.habitacionId && entrada === antes.entrada && salida === antes.salida;
  return igual ? null : { habitacionId, entrada, salida };
}

/** Cómo quedó, y si se puede volver atrás: solo cambió de habitación, así que el precio es el mismo. */
export interface CambioHecho {
  readonly antes: ReservaPorCambiar;
  readonly lugar: Lugar;
  readonly habitacion: string;
  readonly total: Reserva['total'];
  readonly deshecho: boolean;
  /** Se arrastró: quien lo hizo sigue mirando esa parte del calendario. */
  readonly arrastrada: boolean;
}

export const otrasFechas = (a: FechasEscritas, b: Estadia): boolean =>
  a.entrada !== b.entrada || a.salida !== b.salida;

export const seDeshace = ({ antes: { lugar }, lugar: ahora, deshecho }: CambioHecho): boolean =>
  !deshecho && lugar.habitacionId !== ahora.habitacionId && !otrasFechas(lugar, ahora);

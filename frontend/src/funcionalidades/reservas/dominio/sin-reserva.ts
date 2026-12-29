import { type Fecha, type Resultado, sumarDias } from '@gesthor/dominio';

import {
  type Borrador,
  conEmpresa,
  type ErroresBorrador,
  type HabitacionElegida,
} from './borrador';
import { ofrecibles, type TipoOfrecible } from './cotizacion';
import type { ESTADOS_HABITACION } from './llegada';
import type { Cotizacion, Pedido, Rechazo } from './reserva';

export const MAXIMO_NOCHES_SIN_RESERVA = 30;

/** Una libre para quien llega sin reserva (#103), también si falta limpiarla. */
export interface HabitacionParaHoy extends HabitacionElegida {
  readonly tipoId: string;
  readonly estado: (typeof ESTADOS_HABITACION)[number];
  /** Limpia y sin que nadie la usara después: se puede entregar ya. */
  readonly lista: boolean;
  /** Quien ya debía salir no tiene check-out: puede seguir adentro. */
  readonly porSalir: boolean;
}

/** Vende la habitación y hace el check-in de una vez. */
export interface PedidoSinReserva extends Omit<Pedido, 'habitacionId'> {
  readonly habitacionId: string;
  /** Lo genera la app: repetirlo no lo recibe dos veces. */
  readonly llegadaId: string;
}

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no guardó nada. */
export type ErrorSinReserva =
  | Exclude<Rechazo, 'incierta'>
  | 'sin-conexion'
  | 'inesperado'
  | 'no-esta-lista'
  | 'ya-amanecio'
  | 'deshecha'
  | 'pide-contrasena'
  | 'muy-seguido';
export type RespuestaSinReserva<T> = Promise<Resultado<T, ErrorSinReserva>>;

/** Si el intento anterior quedó en duda, esto no la resuelve: la API lo dice antes de mirar el pedido. */
export const sigueEnDuda = (error: ErrorSinReserva, habiaDuda: boolean): boolean =>
  error === 'sin-conexion' ||
  error === 'inesperado' ||
  (habiaDuda &&
    (error === 'muy-seguido' || error === 'sin-permiso' || error === 'pide-contrasena'));

/** Lo que se mandó y no se sabe si quedó. */
export interface EnvioSinReserva {
  readonly pedido: PedidoSinReserva;
  readonly numero: string;
  /** null: sin sus datos. */
  readonly huesped: string | null;
}

/** Lo mandado mientras no se sepa cómo quedó. Vive aparte de lo que se llena: no caduca con ello. */
export interface DudaSinReserva {
  readonly envio: EnvioSinReserva;
  /** Las veces que se mandó sin que se aclarara. */
  readonly intentos: number;
  /** Por qué no se sabe; null mientras se espera la respuesta. */
  readonly error: ErrorSinReserva | null;
}

/** Quedó, y después alguien le cambió la habitación o las noches: ya no hay nada que reintentar. */
export const yaQuedo = ({ error }: DudaSinReserva): boolean => error === 'id-en-uso';

/** Lo que se va llenando. La entrada no se elige: es la noche en curso. */
export interface Recibido extends Pick<
  Borrador,
  | 'reservaId'
  | 'personas'
  | 'tipoId'
  | 'habitacion'
  | 'compania'
  | 'huesped'
  | 'sinDatos'
  | 'plan'
  | 'planElegido'
> {
  readonly llegadaId: string;
  readonly noches: number;
  /** La habitación se tocó allá, no quedó de otro huésped. */
  readonly delCalendario: boolean;
}

export const recibidoVacio = (reservaId: string, llegadaId: string): Recibido => ({
  ...{ reservaId, llegadaId, noches: 1, personas: 2, tipoId: null, habitacion: null },
  ...{ compania: null, huesped: null, sinDatos: false, plan: null, planElegido: false },
  delCalendario: false,
});

export const yaEmpezado = (r: Recibido): boolean =>
  r.huesped !== null ||
  r.sinDatos ||
  r.compania !== null ||
  r.plan !== null ||
  r.noches !== 1 ||
  (r.habitacion !== null && !r.delCalendario);

/** Con sus fechas, como si se fuera a reservar: desde la noche en curso. */
export const comoBorrador = (
  { noches, ...resto }: Omit<Recibido, 'llegadaId' | 'delCalendario'>,
  noche: Fecha,
): Borrador => ({ ...resto, entrada: noche, salida: sumarDias(noche, noches), rechazo: null });

export interface TipoParaHoy {
  readonly tipo: TipoOfrecible;
  readonly habitaciones: readonly HabitacionParaHoy[];
}

/** Las que tienen precio, por tipo y del más barato al más caro. */
export const porTipo = (
  cotizacion: Cotizacion,
  habitaciones: readonly HabitacionParaHoy[],
): readonly TipoParaHoy[] =>
  ofrecibles(cotizacion)
    .map((tipo) => ({ tipo, habitaciones: habitaciones.filter((h) => h.tipoId === tipo.tipoId) }))
    .filter((t) => t.habitaciones.length > 0);

/** Sin nada que comprobar antes de darle la llave. */
export const seEntregaYa = ({ lista, porSalir }: HabitacionParaHoy): boolean => lista && !porSalir;

function faltaParaEntregar({ numero, porSalir, estado }: HabitacionParaHoy): string {
  if (porSalir) return `Falta el check-out de la ${numero}. Hazlo en Llegadas o elige otra.`;
  return estado === 'fuera-de-servicio'
    ? `La ${numero} está fuera de servicio. Elige otra.`
    : `La ${numero} aún no está lista. Espera a que la limpien o elige otra.`;
}

/** Lo que falta, en el orden de la pantalla. */
export function validarRecibido(
  { huesped, sinDatos }: Recibido,
  {
    elegida,
    hayLibres,
    ...a
  }: {
    readonly elegida: HabitacionParaHoy | null;
    /** null: no se pudieron consultar. */
    readonly hayLibres: boolean | null;
    readonly sinPlan: boolean;
    readonly registrando: boolean;
    readonly eligiendoEmpresa: boolean;
    readonly faltaPermiso: boolean;
  },
): ErroresBorrador {
  return {
    ...(elegida
      ? elegida.lista
        ? {}
        : { tipo: faltaParaEntregar(elegida) }
      : {
          tipo:
            hayLibres === null
              ? 'No pudimos consultar las habitaciones.'
              : hayLibres
                ? 'Elige la habitación.'
                : 'No hay ninguna habitación que entregar.',
        }),
    ...(a.eligiendoEmpresa ? { compania: 'Elige la empresa o toca Cancelar.' } : {}),
    ...(a.sinPlan ? { plan: 'Elige un plan o la tarifa normal.' } : {}),
    ...(huesped || sinDatos
      ? a.faltaPermiso
        ? { permiso: 'Guarda su permiso o sigue sin empresa.' }
        : {}
      : {
          huesped: a.registrando
            ? 'Guarda al huésped antes de hacer el check-in.'
            : 'Busca al huésped o sigue sin sus datos.',
        }),
  };
}

export function envioDe(
  recibido: Recibido,
  noche: Fecha,
  { habitacionId, numero, tipoId }: HabitacionParaHoy,
  totalVisto: PedidoSinReserva['totalVisto'],
): EnvioSinReserva {
  const { reservaId, llegadaId, personas, huesped, plan, compania } = recibido;
  return {
    pedido: {
      ...{ reservaId, llegadaId, habitacionId, tipoId, personas, totalVisto },
      ...{ entrada: noche, salida: sumarDias(noche, recibido.noches) },
      huespedId: huesped?.huespedId ?? null,
      planId: plan?.planId ?? null,
      companiaId: compania?.companiaId ?? null,
    },
    numero,
    huesped: huesped?.nombre ?? null,
  };
}

/** Lo que ya no sirve se quita; lo demás sigue como estaba. */
export function trasRechazo(
  recibido: Recibido,
  error: ErrorSinReserva,
  nuevoId: () => string,
): Recibido {
  switch (error) {
    case 'habitacion-ocupada':
    case 'agotada':
      return { ...recibido, habitacion: null, tipoId: null };
    case 'huesped-no-disponible':
      return { ...recibido, huesped: null };
    case 'compania-no-disponible':
      return conEmpresa(recibido, null);
    case 'deshecha':
    case 'id-en-uso':
      return { ...recibido, reservaId: nuevoId(), llegadaId: nuevoId() };
    default:
      return recibido;
  }
}

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

/** Casi siempre basta el primer intento; los demás cubren una caída de la API o de Wompi. */
const ESPERAS_MS = [1, 2, 5, 15, 30, 60, 120, 240].map((m) => m * MINUTO);
const ESPERA_LARGA_MS = 6 * HORA;
/** Después de esto se deja de insistir y queda un error en los registros. */
export const PLAZO_MS = 72 * HORA;
/** Lo que se conserva el evento tal como llegó: trae datos de quien pagó, así que no más. */
export const GUARDA_MS = 30 * 24 * HORA;

/** Lo que contestó el núcleo. Solo `sin-respuesta` se vuelve a intentar. */
export type RespuestaEntrega = 'atendido' | 'desconocido' | 'sin-respuesta';

export interface Intento {
  /** Milisegundos desde 1970. */
  readonly en: number;
  readonly respuesta: RespuestaEntrega;
}

export interface EventoRecibido {
  readonly transaccionId: string;
  /** Tal como llegó, para poder investigar un pago. */
  readonly crudo: string;
}

export interface EventoGuardado extends EventoRecibido {
  readonly recibidoEn: number;
  readonly intentos: readonly Intento[];
}

export type Pendiente = 'entregar' | 'esperar-borrado' | 'abandonar' | 'borrar';

/** Qué toca hacer con el evento cuando suena su alarma. */
export function queToca({ recibidoEn, intentos }: EventoGuardado, ahora: number): Pendiente {
  if (ahora >= recibidoEn + GUARDA_MS) return 'borrar';
  const ultimo = intentos.at(-1);
  if (ultimo && ultimo.respuesta !== 'sin-respuesta') return 'esperar-borrado';
  return ultimo && ahora >= recibidoEn + PLAZO_MS ? 'abandonar' : 'entregar';
}

/** Cuándo volver a mirarlo si este intento no sale. */
export const siguienteIntento = ({ intentos }: EventoGuardado, ahora: number): number =>
  ahora + (ESPERAS_MS[intentos.length] ?? ESPERA_LARGA_MS);

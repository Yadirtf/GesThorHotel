/**
 * Evento ya guardado en la outbox, tal como lo leen los manejadores. Siempre se lee de la base, nunca de la
 * cola: así nadie puede inventar uno escribiendo en Redis. La carga llega sin tipar: cada manejador la valida.
 */
export interface EventoPublicado {
  readonly id: string;
  readonly empresaId: string;
  readonly sedeId: string;
  readonly usuarioId: string;
  readonly tipo: string;
  readonly version: number;
  readonly ocurridoEn: Date;
  readonly carga: unknown;
}

/** Un evento para un manejador: es lo único que viaja por la cola. */
export interface Entrega {
  readonly eventoId: string;
  readonly manejador: string;
}

/** Cola donde el despachador deja las entregas. Encolar dos veces la misma entrega no la duplica. */
export interface ColaEventos {
  encolar(entregas: readonly Entrega[]): Promise<void>;
  /** Vuelve a encolar aunque la cola guarde la entrega como terminada o fallida (la base dice que no). */
  reencolar(entregas: readonly Entrega[]): Promise<void>;
}

/**
 * Reacción de un módulo o integración a uno o más tipos de evento. Debe ser idempotente por `evento.id`
 * (p. ej. usarlo como llave de idempotencia con CONTA o Wompi): si el proceso cae justo después de manejarlo,
 * se vuelve a ejecutar. No hay orden garantizado entre eventos: tolera recibirlos desordenados.
 */
export interface ManejadorEvento {
  /** `<modulo>.<reaccion>`, estable y único: identifica sus entregas. Cambiarlo deja pendientes las viejas. */
  readonly nombre: string;
  readonly tipos: readonly string[];
  manejar(evento: EventoPublicado): Promise<void>;
}

/** Intentos de un manejador sobre una entrega, contados en la base: al llegar aquí se abandona. */
export const MAXIMO_INTENTOS = 25;

export type EstadoEntrega =
  | {
      readonly estado: 'reclamada';
      readonly evento: EventoPublicado;
      readonly intento: number;
      /** Token del reclamo: solo con él se cierra o libera la entrega. */
      readonly reclamo: string;
    }
  | { readonly estado: 'terminada' }
  | { readonly estado: 'ocupada' }
  | { readonly estado: 'sin-confirmar' };

/** Reclamo vigente de una entrega y el número de intento que le corresponde. */
export interface Reclamo {
  readonly reclamo: string;
  readonly intento: number;
}

/** Entregas en la base y su historial de intentos. */
export interface RegistroEntregas {
  /**
   * Reclama la entrega por unos minutos para ejecutarla (otro trabajo con la misma entrega la encuentra
   * ocupada) y devuelve el evento y el número de este intento, contado en la base.
   */
  reclamar(entrega: Entrega): Promise<EstadoEntrega>;
  /** Marca la entrega procesada y anota el intento exitoso, si el reclamo sigue siendo suyo. */
  marcarProcesada(entrega: Entrega, reclamo: Reclamo): Promise<void>;
  /** Anota el fallo y libera el reclamo, si sigue siendo suyo. */
  anotarFallo(entrega: Entrega, reclamo: Reclamo, error: string): Promise<void>;
  /**
   * No se volverá a intentar sola. Con reclamo, solo si sigue siendo suyo; sin él, solo si nadie la tiene
   * reclamada. No hace nada si la entrega no existe o ya terminó.
   */
  abandonar(entrega: Entrega, error: string, reclamo?: Reclamo): Promise<void>;
}

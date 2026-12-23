import type { TemaAviso } from '../../dominio/temas-de-evento';

/**
 * «Algo cambió en esta sede». No dice qué ni quién: cada equipo vuelve a pedirlo por la ruta de siempre, que
 * revisa sus permisos. Así el aviso nunca lleva datos del hotel.
 */
export interface AvisoCambio {
  readonly empresaId: string;
  readonly sedeId: string;
  readonly temas: readonly TemaAviso[];
}

/** Reparte los avisos entre las instancias. Un aviso se puede perder: las pantallas también releen cada tanto. */
export interface CanalAvisos {
  /** Nunca falla ni hace esperar a quien guardó el cambio. */
  publicar(aviso: AvisoCambio): void;
  /** Devuelve cómo dejar de escuchar. */
  escuchar(oyente: (aviso: AvisoCambio) => void): () => void;
}

export const CANAL_AVISOS = Symbol('CanalAvisos');

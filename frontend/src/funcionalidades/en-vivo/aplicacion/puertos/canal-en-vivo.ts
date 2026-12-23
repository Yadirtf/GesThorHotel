import type { TemaEnVivo } from '../../dominio/tema';

export interface OyenteEnVivo {
  /** Algo cambió: hay que volver a leer. No dice qué. */
  readonly alCambiar: (tema: TemaEnVivo) => void;
  readonly alConectar: (conectado: boolean) => void;
}

/** Avisa que algo cambió en una sede (ADR-0023). Si no se puede conectar, sigue intentando sin molestar a nadie. */
export interface CanalEnVivo {
  /** Devuelve cómo dejar de escuchar. */
  readonly escuchar: (sedeId: string, oyente: OyenteEnVivo) => () => void;
}

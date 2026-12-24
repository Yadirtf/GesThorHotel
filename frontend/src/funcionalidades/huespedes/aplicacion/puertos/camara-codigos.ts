import type { Resultado } from '@gesthor/dominio';

export type FalloCamara = 'bloqueada' | 'sin-camara' | 'no-abrio';

/** La cámara que lee códigos de documentos. La imagen nunca sale del equipo. */
export interface CamaraCodigos {
  /**
   * Muestra la cámara en `video` y avisa de cada código que lea, hasta que se cancele la señal: ahí se apaga, aunque el
   * permiso siga pendiente.
   */
  readonly abrir: (
    video: HTMLVideoElement,
    avisos: {
      readonly alLeer: (codigo: string) => void;
      /** Ya abierta, dejó de poder leer. */
      readonly alFallar: () => void;
    },
    senal: AbortSignal,
  ) => Promise<Resultado<{ readonly deFrente: boolean }, FalloCamara>>;
}

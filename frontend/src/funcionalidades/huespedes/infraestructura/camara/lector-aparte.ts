import type { ImagenGris } from './leer-pdf417';

export interface LectorAparte {
  /** Se cumple cuando el lector bajó y puede leer. */
  readonly listo: Promise<unknown>;
  readonly leer: (imagen: ImagenGris) => Promise<string | null>;
  readonly cerrar: () => void;
}

/** El lector de códigos en su propio hilo. Al cerrarlo se corta lo que esté leyendo. */
export function crearLectorAparte(): LectorAparte {
  const hilo = new Worker(new URL('./trabajador-documentos.ts', import.meta.url), {
    type: 'module',
  });
  const respuesta = () =>
    new Promise<string | null>((cumplir, fallar) => {
      hilo.onmessage = ({ data }: MessageEvent<string | null>) => {
        cumplir(data);
      };
      hilo.onerror = () => {
        fallar(new Error('El lector no respondió'));
      };
    });
  const listo = respuesta();
  // Si nadie alcanza a esperarlo, no es un error sin atender.
  listo.catch(() => undefined);
  return {
    listo,
    leer: (imagen) => {
      const leido = respuesta();
      hilo.postMessage(imagen, [imagen.puntos.buffer]);
      return leido;
    },
    cerrar: () => {
      hilo.terminate();
    },
  };
}

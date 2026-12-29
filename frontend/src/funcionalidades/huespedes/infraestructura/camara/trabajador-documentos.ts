import { crearLectorDocumentos } from './lector-documentos';
import type { ImagenGris } from './leer-pdf417';

const leer = crearLectorDocumentos();
// Lee en otro hilo: un código dañado puede tardar segundos, y la pantalla tiene que seguir respondiendo.
globalThis.addEventListener('message', ({ data }: MessageEvent<ImagenGris>) => {
  globalThis.postMessage(leer(data));
});
globalThis.postMessage('listo');

import { type ImagenGris, leerPdf417 } from './leer-pdf417';

// Lee en otro hilo: un código dañado puede tardar segundos, y la pantalla tiene que seguir respondiendo.
globalThis.addEventListener('message', ({ data }: MessageEvent<ImagenGris>) => {
  globalThis.postMessage(leerPdf417(data));
});
globalThis.postMessage('listo');

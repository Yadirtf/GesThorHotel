import { type Contenido, crearTrabajador } from './trabajador';

// Entrada de /sw.js. El build le escribe arriba SIN_SENAL (plugins/sin-senal.ts).
interface EventoDeTrabajador extends Event {
  readonly waitUntil: (trabajo: Promise<unknown>) => void;
}
interface EventoDePeticion extends EventoDeTrabajador {
  readonly request: Request;
  readonly respondWith: (respuesta: Promise<Response>) => void;
}
interface Ambito {
  readonly SIN_SENAL: Contenido | null;
  readonly registration: { readonly unregister: () => Promise<boolean> };
  readonly skipWaiting: () => Promise<void>;
  addEventListener(tipo: 'install' | 'activate', oyente: (e: EventoDeTrabajador) => void): void;
  addEventListener(tipo: 'fetch', oyente: (e: EventoDePeticion) => void): void;
}

const ambito = globalThis as unknown as Ambito;
const contenido = ambito.SIN_SENAL;
const trabajador = crearTrabajador({
  origen: location.origin,
  caches,
  pedir: (peticion, opciones) => fetch(peticion, opciones),
  esperar: (ms) => new Promise((listo) => setTimeout(listo, ms)),
});

ambito.addEventListener('install', (evento) => {
  // Sin esperar a que se cierren las pestañas: así un arreglo, o el apagado, llega de una vez.
  const listo = () => ambito.skipWaiting();
  evento.waitUntil(contenido ? trabajador.instalar(contenido).then(listo) : listo());
});

ambito.addEventListener('activate', (evento) => {
  evento.waitUntil(
    contenido
      ? trabajador.limpiar()
      : trabajador.quitarTodo().then(() => ambito.registration.unregister()),
  );
});

if (contenido) {
  ambito.addEventListener('fetch', (evento) => {
    const respuesta = trabajador.responder(evento.request);
    if (respuesta) evento.respondWith(respuesta);
  });
}

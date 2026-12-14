import { crearApp, crearVigilancia, type Entorno } from './composicion.js';

const app = crearApp();

export default {
  fetch: (peticion, entorno, contexto) => app.fetch(peticion, entorno, contexto),
  scheduled: (_controlador, entorno, contexto) => {
    const vigilancia = crearVigilancia(entorno);
    if (vigilancia) contexto.waitUntil(vigilancia.ejecutar());
  },
} satisfies ExportedHandler<Entorno>;

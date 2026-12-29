import { describe, expect, it } from 'vitest';

import { crearTrabajador } from './trabajador';

const ORIGEN = 'https://app.prueba.co';
const HTML = { headers: { 'content-type': 'text/html; charset=utf-8' } };
const CODIGO = { headers: { 'content-type': 'text/javascript' } };
const V1 = { version: 'v1', entrada: 'assets/app-1.js', archivos: ['/assets/app-1.js'] };
const V2 = { version: 'v2', entrada: 'assets/app-2.js', archivos: ['/assets/app-2.js'] };

/** Un navegador con su caché y una red que la prueba cambia. */
function navegador() {
  const guardado = new Map<string, Map<string, Response>>();
  const copia = (r: Response | undefined) => r?.clone();
  const ruta = (r: RequestInfo | URL) => new URL(r instanceof Request ? r.url : r, ORIGEN).pathname;
  const abierta = (nombre: string) => {
    const cache = guardado.get(nombre) ?? new Map<string, Response>();
    guardado.set(nombre, cache);
    return {
      match: (r: RequestInfo | URL) => Promise.resolve(copia(cache.get(ruta(r)))),
      put: (r: RequestInfo | URL, respuesta: Response) => {
        cache.set(ruta(r), respuesta);
        return Promise.resolve();
      },
    } as Cache;
  };
  const caches: CacheStorage = {
    open: (nombre) => Promise.resolve(abierta(nombre)),
    keys: () => Promise.resolve([...guardado.keys()]),
    delete: (nombre) => Promise.resolve(guardado.delete(nombre)),
    has: (nombre) => Promise.resolve(guardado.has(nombre)),
    match: (r) =>
      Promise.resolve(copia([...guardado.values()].flatMap((c) => c.get(ruta(r)) ?? [])[0])),
  };
  const red: { responde: (ruta: string) => Response | Promise<Response>; pedidas: string[] } = {
    responde: () => Response.error(),
    pedidas: [],
  };
  const trabajador = crearTrabajador({
    origen: ORIGEN,
    caches,
    pedir: async (peticion) => {
      const cual = ruta(peticion);
      red.pedidas.push(cual);
      return red.responde(cual);
    },
    esperar: () => Promise.resolve(),
  });
  /** Publica una versión: la página la nombra y sus archivos existen. */
  const publicar = ({ entrada, archivos }: typeof V1) => {
    red.responde = (cual) =>
      archivos.includes(cual)
        ? new Response(`codigo ${cual}`, CODIGO)
        : new Response(`<script src="/${entrada}">`, HTML);
  };
  return { trabajador, red, publicar, nombres: () => [...guardado.keys()] };
}

const pedido = (ruta: string, mode = 'navigate', method = 'GET') => {
  const peticion = new Request(new URL(ruta, ORIGEN), { method });
  Object.defineProperty(peticion, 'mode', { value: mode });
  return peticion;
};
const texto = async (r: Promise<Response> | null) => (await r)?.text();
const sinRed = () => Promise.reject(new TypeError('sin red'));

describe('El trabajador que abre la app sin señal (#104)', () => {
  it('sin red abre cualquier pantalla con el armazón y sus archivos', async () => {
    const { trabajador, red, publicar } = navegador();
    publicar(V1);
    await trabajador.instalar(V1);
    red.responde = sinRed;
    expect(await texto(trabajador.responder(pedido('/limpieza')))).toContain('app-1.js');
    expect(await texto(trabajador.responder(pedido('/calendario')))).toContain('app-1.js');
    expect(await texto(trabajador.responder(pedido('/assets/app-1.js', 'cors')))).toBe(
      'codigo /assets/app-1.js',
    );
  });

  it('con señal la página viene de la red; si el servicio falla, la guardada', async () => {
    const { trabajador, red, publicar } = navegador();
    publicar(V1);
    await trabajador.instalar(V1);
    red.responde = () => new Response('nueva', HTML);
    expect(await texto(trabajador.responder(pedido('/calendario')))).toBe('nueva');
    red.responde = () => new Response('caído', { ...HTML, status: 503 });
    expect(await texto(trabajador.responder(pedido('/calendario')))).toContain('app-1.js');
  });

  it('con la red lenta no hace esperar a quien limpia, y las demás pantallas sí esperan', async () => {
    const { trabajador, red, publicar } = navegador();
    publicar(V1);
    await trabajador.instalar(V1);
    red.responde = () =>
      new Promise((listo) => {
        setTimeout(() => {
          listo(new Response('tarde', HTML));
        }, 20);
      });
    expect(await texto(trabajador.responder(pedido('/limpieza')))).toContain('app-1.js');
    expect(await texto(trabajador.responder(pedido('/calendario')))).toBe('tarde');
  });

  it('no toca la API, otros sitios, la presentación ni lo que no es leer', () => {
    const { trabajador, red } = navegador();
    for (const peticion of [
      new Request('https://api.prueba.co/api/v1/limpieza/mis-tareas'),
      new Request('https://challenges.cloudflare.com/turnstile/v0/api.js'),
      pedido('/hoteles'),
      pedido('/hoteles.html'),
      pedido('/assets/app-1.js', 'cors', 'POST'),
      pedido('/favicon.svg', 'no-cors'),
    ]) {
      expect(trabajador.responder(peticion)).toBeNull();
    }
    expect(red.pedidas).toEqual([]);
  });

  it('no se instala a medias: ni con un archivo que ya no existe ni con la página de otra versión', async () => {
    const { trabajador, publicar, nombres } = navegador();
    publicar(V1);
    await trabajador.instalar(V1);
    await expect(
      trabajador.instalar({ ...V1, version: 'v2', archivos: ['/assets/vieja.js'] }),
    ).rejects.toThrow('No se pudo guardar');
    await expect(trabajador.instalar(V2)).rejects.toThrow('otra versión');
    expect(nombres()).toEqual(['gesthor-app-v1']);
  });

  it('conserva la versión anterior y borra las demás; apagado, no deja ninguna', async () => {
    const { trabajador, red, publicar, nombres } = navegador();
    for (const v of [{ ...V1, version: 'v0' }, V1, V2]) {
      publicar(v);
      await trabajador.instalar(v);
    }
    await trabajador.limpiar();
    expect(nombres()).toEqual(['gesthor-app-v1', 'gesthor-app-v2']);
    red.responde = sinRed;
    // Sin red abre la más nueva, y una pestaña de antes sigue encontrando lo suyo.
    expect(await texto(trabajador.responder(pedido('/')))).toContain('app-2.js');
    expect(await texto(trabajador.responder(pedido('/assets/app-1.js', 'cors')))).toBe(
      'codigo /assets/app-1.js',
    );
    await trabajador.quitarTodo();
    expect(nombres()).toEqual([]);
    await expect(trabajador.responder(pedido('/'))).rejects.toThrow('sin red');
  });
});

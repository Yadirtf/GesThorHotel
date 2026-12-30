/** Lo que el trabajador necesita del navegador; en las pruebas se le da uno de mentira. */
export interface Alrededor {
  readonly origen: string;
  readonly caches: Pick<CacheStorage, 'open' | 'keys' | 'delete' | 'match'>;
  readonly pedir: (peticion: Request | string, opciones?: RequestInit) => Promise<Response>;
  readonly esperar: (ms: number) => Promise<void>;
}

/** Lo que el build deja anotado en sw.js. */
export interface Contenido {
  readonly version: string;
  /** El archivo de entrada: si la página no lo nombra, es la de otra versión. */
  readonly entrada: string;
  readonly archivos: readonly string[];
}

const PREFIJO = 'gesthor-app-';
/** Cualquier página de la app abre con el mismo armazón. */
const ARMAZON = '/';
const PACIENCIA_MS = 4_000;
/** Las que abre quien limpia, con todo lo suyo guardado. A las demás les faltarían partes: esperan a la red. */
const CON_TODO_GUARDADO = new Set(['/', '/limpieza', '/entrar']);
/** Página aparte, sin la app. */
const PRESENTACION = /^\/hoteles(?:\.html)?\/?$/;

const esCodigo = (r: Response) => r.ok && !(r.headers.get('content-type') ?? '').includes('html');

/**
 * Abre la app sin señal (#104, ADR-0039). Solo guarda los archivos de la app, iguales para todos: nunca lo que
 * responde la API. Con señal, la página siempre viene de la red.
 */
export function crearTrabajador({ origen, caches, pedir, esperar }: Alrededor) {
  const propias = async () => (await caches.keys()).filter((n) => n.startsWith(PREFIJO));

  const armazon = async (): Promise<Response | undefined> => {
    // La más nueva primero: la que corresponde a este trabajador.
    for (const nombre of (await propias()).reverse()) {
      const guardado = await (await caches.open(nombre)).match(ARMAZON);
      if (guardado) return guardado;
    }
    return undefined;
  };

  const pagina = async (peticion: Request, ruta: string): Promise<Response> => {
    const deRed = pedir(peticion).then((r) => (r.status >= 500 ? null : r));
    const intento = deRed.catch(() => null);
    const primera = CON_TODO_GUARDADO.has(ruta)
      ? await Promise.race([intento, esperar(PACIENCIA_MS).then(() => null)])
      : await intento;
    return primera ?? (await armazon()) ?? pedir(peticion);
  };

  return {
    /** Todo o nada: si falta un archivo, sigue el trabajador anterior con lo suyo. */
    async instalar({ version, entrada, archivos }: Contenido): Promise<void> {
      const nombre = `${PREFIJO}${version}`;
      await caches.delete(nombre);
      const cache = await caches.open(nombre);
      try {
        const portada = await pedir(ARMAZON, { cache: 'no-cache' });
        const html = await portada.clone().text();
        if (!portada.ok || !html.includes(entrada))
          throw new Error('La página es de otra versión.');
        await Promise.all(
          archivos.map(async (archivo) => {
            const r = await pedir(archivo);
            // Un archivo que ya no existe responde 200 con la página de la app.
            if (!esCodigo(r)) throw new Error(`No se pudo guardar ${archivo}.`);
            await cache.put(archivo, r);
          }),
        );
        await cache.put(ARMAZON, portada);
      } catch (error) {
        await caches.delete(nombre);
        throw error;
      }
    },

    /** Deja la suya y la anterior: una pestaña abierta antes de publicar todavía pide sus archivos. */
    async limpiar(): Promise<void> {
      await Promise.all((await propias()).slice(0, -2).map((n) => caches.delete(n)));
    },

    async quitarTodo(): Promise<void> {
      await Promise.all((await propias()).map((n) => caches.delete(n)));
    },

    /** null: el navegador la pide como siempre. */
    responder(peticion: Request): Promise<Response> | null {
      const { origin, pathname } = new URL(peticion.url);
      if (peticion.method !== 'GET' || origin !== origen || PRESENTACION.test(pathname))
        return null;
      if (peticion.mode === 'navigate') return pagina(peticion, pathname);
      if (!pathname.startsWith('/assets/')) return null;
      // Su nombre cambia con su contenido: el guardado siempre sirve.
      return caches.match(peticion.url).then((guardado) => guardado ?? pedir(peticion));
    },
  };
}

import { exito, fallo, type Resultado } from '@gesthor/dominio';
import type { z } from 'zod';

import { construirRuta } from './construir-ruta';
import type {
  CuerpoPatch,
  CuerpoPost,
  CuerpoPut,
  OpcionesEnvio,
  OpcionesGet,
  OpcionesPatch,
  OpcionesPut,
  RespuestaGet,
  RespuestaPatchExito,
  RespuestaPostExito,
  RespuestaPutExito,
  RutaGet,
  RutaPatch,
  RutaPost,
  RutaPut,
} from './contrato-api';
import type { ErrorHttp } from './error-http';
import type { EsquemaDelContrato } from './tipos-contrato';

export interface ClienteHttp {
  /**
   * GET a una ruta del contrato. Valida el cuerpo de las respuestas 2xx con `esquema`, que debe
   * producir exactamente el tipo del contrato; si no lo cumple, el error es `formato`. Los cuerpos
   * de error llegan sin validar en `ErrorHttp.cuerpo`.
   */
  obtener<R extends RutaGet, S extends z.ZodType>(
    ruta: R,
    esquema: S & EsquemaDelContrato<S, RespuestaGet<R>>,
    ...opciones: OpcionesGet<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;

  /**
   * POST a una ruta del contrato con el cuerpo que el contrato pide (undefined si no lleva). Valida la
   * respuesta 2xx con `esquema` (tipo exacto del 201, o del 200, o undefined si es 204). No reintenta:
   * un POST no es idempotente. Lleva la cabecera anti-CSRF (ADR-0012); la cookie de sesión, solo con
   * `conCookie` (iniciar, renovar y cerrar sesión). `parametros` es obligatorio si la ruta los tiene.
   */
  enviar<R extends RutaPost, S extends z.ZodType>(
    ruta: R,
    cuerpo: CuerpoPost<R>,
    esquema: S & EsquemaDelContrato<S, RespuestaPostExito<R>>,
    ...opciones: OpcionesEnvio<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;

  /** PUT a una ruta del contrato: reemplaza el recurso entero. Mismas reglas que `enviar`. */
  reemplazar<R extends RutaPut, S extends z.ZodType>(
    ruta: R,
    cuerpo: CuerpoPut<R>,
    esquema: S & EsquemaDelContrato<S, RespuestaPutExito<R>>,
    ...opciones: OpcionesPut<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;

  /** PATCH a una ruta del contrato: cambia solo lo que viaja en el cuerpo. Mismas reglas que `enviar`. */
  actualizar<R extends RutaPatch, S extends z.ZodType>(
    ruta: R,
    cuerpo: CuerpoPatch<R>,
    esquema: S & EsquemaDelContrato<S, RespuestaPatchExito<R>>,
    ...opciones: OpcionesPatch<R>
  ): Promise<Resultado<z.output<S>, ErrorHttp>>;
}

export interface OpcionesClienteHttp {
  readonly urlBase: string;
  readonly tiempoLimiteMs?: number;
  /** Permite inyectar un `fetch` distinto (pruebas). Por defecto, el del navegador. */
  readonly fetch?: typeof fetch;
  /** Token de acceso vigente, si hay sesión: va como `Authorization: Bearer`. Vive solo en memoria. */
  readonly tokenAcceso?: () => string | null;
  /** Sede en la que trabaja la persona, si eligió una: va como `x-gesthor-sede` (ADR-0013). */
  readonly sedeActiva?: () => string | null;
}

const TIEMPO_LIMITE_POR_DEFECTO_MS = 10_000;

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH';

interface OpcionesRuta {
  readonly parametros?: Readonly<Record<string, string | number | boolean>>;
  readonly consulta?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly conCookie?: boolean;
  readonly publica?: boolean;
}

/**
 * Cliente HTTP mínimo sobre `fetch`: rutas y respuestas del contrato, tiempo límite con
 * AbortController y errores convertidos a `Resultado`. Nunca registra cabeceras, tokens ni cuerpos.
 */
export function crearClienteHttp(opciones: OpcionesClienteHttp): ClienteHttp {
  const tiempoLimiteMs = opciones.tiempoLimiteMs ?? TIEMPO_LIMITE_POR_DEFECTO_MS;
  const hacerFetch = opciones.fetch ?? globalThis.fetch.bind(globalThis);

  async function pedirJson(
    metodo: Metodo,
    ruta: string,
    cuerpo?: unknown,
    conCookie = false,
    publica = false,
  ): Promise<Resultado<unknown, ErrorHttp>> {
    const controlador = new AbortController();
    const temporizador = setTimeout(() => {
      controlador.abort();
    }, tiempoLimiteMs);
    try {
      const token = publica ? null : (opciones.tokenAcceso?.() ?? null);
      // La sede solo acompaña a una petición con sesión: una pública no tiene por qué llevarla.
      const sede = token === null ? null : (opciones.sedeActiva?.() ?? null);
      const respuesta = await hacerFetch(`${opciones.urlBase}${ruta}`, {
        method: metodo,
        headers: cabeceras(metodo, token, sede, cuerpo !== undefined),
        ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
        // La cookie del refresh solo viaja a las rutas de sesión que la piden, no en cada POST.
        credentials: conCookie ? 'include' : 'same-origin',
        signal: controlador.signal,
      });
      return await interpretar(respuesta);
    } catch {
      return controlador.signal.aborted
        ? fallo({ tipo: 'tiempo-agotado', tiempoLimiteMs })
        : fallo({ tipo: 'red' });
    } finally {
      clearTimeout(temporizador);
    }
  }

  return {
    async obtener(ruta, esquema, ...resto) {
      const { parametros, consulta } = (resto[0] ?? {}) as OpcionesRuta;
      const respuesta = await pedirJson('GET', construirRuta(ruta, parametros, consulta));
      return validar(respuesta, esquema);
    },
    async enviar(ruta, cuerpo, esquema, ...resto) {
      const { parametros, conCookie, publica } = (resto[0] ?? {}) as OpcionesRuta;
      const destino = construirRuta(ruta, parametros);
      return validar(
        await pedirJson('POST', destino, cuerpo, conCookie === true, publica === true),
        esquema,
      );
    },
    async reemplazar(ruta, cuerpo, esquema, ...resto) {
      const { parametros } = (resto[0] ?? {}) as OpcionesRuta;
      return validar(await pedirJson('PUT', construirRuta(ruta, parametros), cuerpo), esquema);
    },
    async actualizar(ruta, cuerpo, esquema, ...resto) {
      const { parametros } = (resto[0] ?? {}) as OpcionesRuta;
      return validar(await pedirJson('PATCH', construirRuta(ruta, parametros), cuerpo), esquema);
    },
  };
}

/** Cabeceras de cada petición. El X-Request-Id cruza este pedido con los logs de la API (la devuelve igual). */
function cabeceras(
  metodo: Metodo,
  token: string | null,
  sede: string | null,
  conCuerpo: boolean,
): Record<string, string> {
  return {
    Accept: 'application/json',
    'X-Request-Id': crypto.randomUUID(),
    ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    ...(sede === null ? {} : { 'X-Gesthor-Sede': sede }),
    ...(metodo === 'GET' ? {} : { 'X-Gesthor-Csrf': '1' }),
    ...(conCuerpo ? { 'Content-Type': 'application/json' } : {}),
  };
}

/** Un 2xx con su JSON (o vacío si 204); un error con el cuerpo que traiga, sin validar. */
async function interpretar(respuesta: Response): Promise<Resultado<unknown, ErrorHttp>> {
  const leido = respuesta.status === 204 ? exito(undefined) : await leerJson(respuesta);
  if (!respuesta.ok) {
    return fallo({
      tipo: 'respuesta',
      estado: respuesta.status,
      cuerpo: leido.ok ? leido.valor : undefined,
    });
  }
  return leido.ok ? leido : fallo({ tipo: 'formato' });
}

function validar<S extends z.ZodType>(
  respuesta: Resultado<unknown, ErrorHttp>,
  esquema: S,
): Resultado<z.output<S>, ErrorHttp> {
  if (!respuesta.ok) return respuesta;
  const analisis = esquema.safeParse(respuesta.valor);
  return analisis.success ? exito(analisis.data) : fallo({ tipo: 'formato' });
}

async function leerJson(respuesta: Response): Promise<Resultado<unknown, 'no-es-json'>> {
  try {
    return exito(await respuesta.json());
  } catch {
    return fallo('no-es-json');
  }
}

import { exito, fallo, type Resultado } from '@gesthor/dominio';
import type { z } from 'zod';

import { construirRuta } from './construir-ruta';
import type { OpcionesGet, RespuestaGet, RutaGet } from './contrato-api';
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
}

export interface OpcionesClienteHttp {
  readonly urlBase: string;
  readonly tiempoLimiteMs?: number;
  /** Permite inyectar un `fetch` distinto (pruebas). Por defecto, el del navegador. */
  readonly fetch?: typeof fetch;
}

const TIEMPO_LIMITE_POR_DEFECTO_MS = 10_000;

interface OpcionesRuta {
  readonly parametros?: Readonly<Record<string, string | number | boolean>>;
  readonly consulta?: Readonly<Record<string, string | number | boolean | undefined>>;
}

/**
 * Cliente HTTP mínimo sobre `fetch`: rutas y respuestas del contrato, tiempo límite con
 * AbortController y errores convertidos a `Resultado`. Nunca registra cabeceras, tokens ni cuerpos.
 */
export function crearClienteHttp(opciones: OpcionesClienteHttp): ClienteHttp {
  const tiempoLimiteMs = opciones.tiempoLimiteMs ?? TIEMPO_LIMITE_POR_DEFECTO_MS;
  const hacerFetch = opciones.fetch ?? globalThis.fetch.bind(globalThis);

  async function obtenerJson(ruta: string): Promise<Resultado<unknown, ErrorHttp>> {
    const controlador = new AbortController();
    const temporizador = setTimeout(() => {
      controlador.abort();
    }, tiempoLimiteMs);
    try {
      const respuesta = await hacerFetch(`${opciones.urlBase}${ruta}`, {
        method: 'GET',
        // Id para cruzar este pedido con los logs de la API (la API lo devuelve igual).
        headers: { Accept: 'application/json', 'X-Request-Id': crypto.randomUUID() },
        signal: controlador.signal,
      });
      const cuerpo = await leerJson(respuesta);
      if (!respuesta.ok) {
        return fallo({
          tipo: 'respuesta',
          estado: respuesta.status,
          cuerpo: cuerpo.ok ? cuerpo.valor : undefined,
        });
      }
      return cuerpo.ok ? cuerpo : fallo({ tipo: 'formato' });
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
      const respuesta = await obtenerJson(construirRuta(ruta, parametros, consulta));
      if (!respuesta.ok) return respuesta;
      const analisis = esquema.safeParse(respuesta.valor);
      return analisis.success ? exito(analisis.data) : fallo({ tipo: 'formato' });
    },
  };
}

async function leerJson(respuesta: Response): Promise<Resultado<unknown, 'no-es-json'>> {
  try {
    return exito(await respuesta.json());
  } catch {
    return fallo('no-es-json');
  }
}

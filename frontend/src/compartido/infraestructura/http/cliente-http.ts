import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { RutaGet } from './contrato-api';
import type { ErrorHttp } from './error-http';

export interface ClienteHttp {
  /**
   * Hace GET a una ruta del contrato (relativa a la URL base) y devuelve el JSON sin validar:
   * cada adaptador lo valida con un esquema zod atado al tipo del contrato (`RespuestaGet`).
   */
  obtenerJson(ruta: RutaGet): Promise<Resultado<unknown, ErrorHttp>>;
}

export interface OpcionesClienteHttp {
  readonly urlBase: string;
  readonly tiempoLimiteMs?: number;
  /** Permite inyectar un `fetch` distinto (pruebas). Por defecto, el del navegador. */
  readonly fetch?: typeof fetch;
}

const TIEMPO_LIMITE_POR_DEFECTO_MS = 10_000;

/**
 * Cliente HTTP mínimo sobre `fetch`: tiempo límite con AbortController y
 * errores convertidos a `Resultado`. Nunca registra cabeceras, tokens ni cuerpos.
 */
export function crearClienteHttp(opciones: OpcionesClienteHttp): ClienteHttp {
  const tiempoLimiteMs = opciones.tiempoLimiteMs ?? TIEMPO_LIMITE_POR_DEFECTO_MS;
  const hacerFetch = opciones.fetch ?? globalThis.fetch.bind(globalThis);

  return {
    async obtenerJson(ruta) {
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

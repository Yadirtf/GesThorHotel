import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { CABECERA_FIRMA, firmarPeticion } from '@gesthor/firma-borde';

export interface OpcionesClienteFirmado {
  /** Origen del núcleo, p. ej. `https://gesthor-api.onrender.com` (ver leerOrigenNucleo). */
  readonly origen: string;
  /** Llave propia de este Worker (SECRETO_NUCLEO), derivada del maestro que guarda el núcleo. */
  readonly secreto: string;
  /** Nombre de este Worker; va firmado, así el núcleo sabe quién llama y qué puede pedir. */
  readonly emisor: string;
  readonly fetch?: typeof fetch;
  readonly ahora?: () => number;
  readonly tiempoMaximoMs?: number;
}

export interface RespuestaNucleo {
  readonly estado: number;
  readonly cuerpo: unknown;
}

export type ErrorClienteFirmado =
  'ruta-fuera-del-nucleo' | 'no-se-pudo-firmar' | 'sin-respuesta' | 'respuesta-no-json';

export interface ClienteFirmado {
  solicitar(
    metodo: string,
    ruta: string,
    cuerpo?: unknown,
  ): Promise<Resultado<RespuestaNucleo, ErrorClienteFirmado>>;
}

/**
 * Cliente HTTP hacia el núcleo que firma cada petición con HMAC (ADR-0010) y corta a los 5 s.
 * Firma la URL ya normalizada por `new URL`, que es la que llega, y nunca sale del origen del núcleo.
 */
export function crearClienteFirmado(opciones: OpcionesClienteFirmado): ClienteFirmado {
  const hacerFetch = opciones.fetch ?? fetch;
  const ahora = opciones.ahora ?? (() => Math.floor(Date.now() / 1000));
  return {
    async solicitar(metodo, ruta, cuerpo) {
      const url = new URL(ruta, opciones.origen);
      if (url.origin !== opciones.origen) return fallo('ruta-fuera-del-nucleo');
      const texto = cuerpo === undefined ? '' : JSON.stringify(cuerpo);
      const firma = await firmarPeticion(
        { metodo, ruta: url.pathname + url.search, cuerpo: texto },
        { secreto: opciones.secreto, emisor: opciones.emisor, destino: 'nucleo', ahora: ahora() },
      );
      if (!firma.ok) return fallo('no-se-pudo-firmar');
      const cabeceras: Record<string, string> = {
        [CABECERA_FIRMA]: firma.valor,
        accept: 'application/json',
      };
      if (texto) cabeceras['content-type'] = 'application/json';
      let respuesta: Response;
      try {
        respuesta = await hacerFetch(url, {
          method: metodo,
          headers: cabeceras,
          ...(texto ? { body: texto } : {}),
          // workerd no acepta 'error'. Con 'manual' la redirección se devuelve sin seguirla.
          redirect: 'manual',
          signal: AbortSignal.timeout(opciones.tiempoMaximoMs ?? 5000),
        });
      } catch {
        return fallo('sin-respuesta');
      }
      try {
        return exito({ estado: respuesta.status, cuerpo: await respuesta.json() });
      } catch {
        return fallo('respuesta-no-json');
      }
    },
  };
}

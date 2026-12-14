import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { CABECERA_FIRMA, firmarPeticion } from '@gesthor/firma-borde';

export interface OpcionesClienteFirmado {
  /** Origen del núcleo, p. ej. `https://gesthor-api.onrender.com`. */
  readonly origen: string;
  readonly secreto: string;
  readonly fetch?: typeof fetch;
  readonly ahora?: () => number;
  readonly tiempoMaximoMs?: number;
}

export interface RespuestaNucleo {
  readonly estado: number;
  readonly cuerpo: unknown;
}

export type ErrorClienteFirmado = 'no-se-pudo-firmar' | 'sin-respuesta' | 'respuesta-no-json';

export interface ClienteFirmado {
  solicitar(
    metodo: string,
    ruta: string,
    cuerpo?: unknown,
  ): Promise<Resultado<RespuestaNucleo, ErrorClienteFirmado>>;
}

/** Cliente HTTP que firma cada petición al núcleo con HMAC (ADR-0010) y corta a los 5 s. */
export function crearClienteFirmado(opciones: OpcionesClienteFirmado): ClienteFirmado {
  const hacerFetch = opciones.fetch ?? fetch;
  const ahora = opciones.ahora ?? (() => Math.floor(Date.now() / 1000));
  return {
    async solicitar(metodo, ruta, cuerpo) {
      const texto = cuerpo === undefined ? '' : JSON.stringify(cuerpo);
      const firma = await firmarPeticion(
        { metodo, ruta, cuerpo: texto },
        { secreto: opciones.secreto, ahora: ahora() },
      );
      if (!firma.ok) return fallo('no-se-pudo-firmar');
      const cabeceras: Record<string, string> = {
        [CABECERA_FIRMA]: firma.valor,
        accept: 'application/json',
      };
      if (texto) cabeceras['content-type'] = 'application/json';
      let respuesta: Response;
      try {
        respuesta = await hacerFetch(new URL(ruta, opciones.origen), {
          method: metodo,
          headers: cabeceras,
          ...(texto ? { body: texto } : {}),
          redirect: 'error',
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

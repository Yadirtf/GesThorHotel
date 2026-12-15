import {
  type AccionVerificada,
  LARGO_MAXIMO_TOKEN,
  type VerificadorHumano,
} from '../../aplicacion/puertos/verificador-humano';

export const URL_SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const ESPERA_MS = 5_000;

interface RespuestaSiteverify {
  readonly success?: unknown;
  readonly hostname?: unknown;
  readonly action?: unknown;
}

interface Avisos {
  warn(mensaje: string): void;
}

export interface OpcionesTurnstile {
  readonly secreto: string;
  /** Hosts de la app (de ORIGENES_CORS): un token resuelto en otro sitio no vale aquí. */
  readonly hosts: readonly string[];
  readonly avisos: Avisos;
  /** Se inyecta en las pruebas. */
  readonly pedir?: typeof fetch;
}

/**
 * Verifica el token en el servidor de Cloudflare (siteverify). Falla cerrado: si Cloudflare no responde a
 * tiempo o responde algo raro, el token no vale y el formulario pide resolver el reto otra vez. Cada token es
 * de un solo uso: Cloudflare rechaza el segundo intento con el mismo.
 */
export class VerificadorTurnstile implements VerificadorHumano {
  private readonly pedir: typeof fetch;

  constructor(private readonly opciones: OpcionesTurnstile) {
    this.pedir = opciones.pedir ?? fetch;
  }

  async verificar(token: string | null, ip: string, accion: AccionVerificada): Promise<boolean> {
    if (!token || token.length > LARGO_MAXIMO_TOKEN) return false;
    const cuerpo = new URLSearchParams({ secret: this.opciones.secreto, response: token });
    if (ip) cuerpo.set('remoteip', ip);
    try {
      const respuesta = await this.pedir(URL_SITEVERIFY, {
        method: 'POST',
        body: cuerpo,
        signal: AbortSignal.timeout(ESPERA_MS),
      });
      if (!respuesta.ok) {
        this.opciones.avisos.warn(`Turnstile respondió ${respuesta.status}`);
        return false;
      }
      return this.aceptable((await respuesta.json()) as RespuestaSiteverify, accion);
    } catch (error) {
      this.opciones.avisos.warn(`Turnstile no respondió: ${(error as Error).name}`);
      return false;
    }
  }

  private aceptable(datos: RespuestaSiteverify, accion: AccionVerificada): boolean {
    return (
      datos.success === true &&
      datos.action === accion &&
      typeof datos.hostname === 'string' &&
      this.opciones.hosts.includes(datos.hostname)
    );
  }
}

/**
 * Sin TURNSTILE_SECRETO: fuera de producción deja pasar (desarrollo y pruebas sin Cloudflare); en producción
 * nada pasa, así que el tope suave por correo se vuelve un bloqueo de una hora en vez de abrirse.
 */
export class VerificadorSinTurnstile implements VerificadorHumano {
  constructor(private readonly dejarPasar: boolean) {}

  verificar(): Promise<boolean> {
    return Promise.resolve(this.dejarPasar);
  }
}

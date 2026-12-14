import {
  crearAppBase,
  crearClienteFirmado,
  crearRegistroConsola,
  leerOrigenNucleo,
  leerSecreto,
} from '@gesthor/borde';
import { type Hono } from 'hono';
import { VigilarNucleo } from './aplicacion/vigilar-nucleo.js';
import { AvisosEnRegistro } from './infraestructura/avisos-en-registro.js';
import { SondaNucleoFirmada } from './infraestructura/sonda-nucleo-firmada.js';
import { registrarRutas } from './presentacion/rutas.js';

/** Variables y secretos del Worker (wrangler.jsonc y `wrangler secret put`). */
export interface Entorno {
  readonly NUCLEO_URL?: string;
  readonly SECRETO_NUCLEO?: string;
}

/** Nombre de este Worker: identifica sus registros y va firmado en cada petición al núcleo. */
export const SERVICIO = 'salud-borde';

const registro = crearRegistroConsola(SERVICIO);

/** La app HTTP no depende de la configuración: siempre arranca. */
export const crearApp = (): Hono => registrarRutas(crearAppBase(registro));

/**
 * Arma el caso de uso con el entorno. Con configuración inválida no hace peticiones: lo registra como
 * error para que la alerta salte, sin mostrar el valor del secreto.
 */
export function crearVigilancia(
  entorno: Entorno,
  fetchNucleo: typeof fetch = fetch,
): VigilarNucleo | null {
  const origen = leerOrigenNucleo(entorno.NUCLEO_URL);
  const secreto = leerSecreto(entorno.SECRETO_NUCLEO);
  if (!origen.ok || !secreto.ok) {
    registro.escribir('error', 'Configuración inválida', {
      origen: origen.ok ? 'ok' : origen.error,
      secreto: secreto.ok ? 'ok' : secreto.error,
    });
    return null;
  }
  const cliente = crearClienteFirmado({
    origen: origen.valor,
    secreto: secreto.valor,
    emisor: SERVICIO,
    fetch: fetchNucleo,
  });
  return new VigilarNucleo(new SondaNucleoFirmada(cliente), new AvisosEnRegistro(registro), {
    ahoraMs: () => Date.now(),
  });
}

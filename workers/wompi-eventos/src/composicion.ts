import {
  crearAppBase,
  crearClienteFirmado,
  crearRegistroConsola,
  leerOrigenNucleo,
  leerSecreto,
} from '@gesthor/borde';
import { type Hono } from 'hono';
import { EntregarEvento } from './aplicacion/entregar-evento.js';
import { type Recibo } from './aplicacion/puertos/buzones.js';
import { type Nucleo } from './aplicacion/puertos/nucleo.js';
import { RecibirEvento } from './aplicacion/recibir-evento.js';
import { type EventoRecibido } from './dominio/entrega.js';
import { AvisosEnRegistro } from './infraestructura/avisos-en-registro.js';
import { ComprobadorChecksum } from './infraestructura/comprobador-checksum.js';
import { type Almacen, MemoriaDurable } from './infraestructura/memoria-durable.js';
import { NucleoFirmado } from './infraestructura/nucleo-firmado.js';
import { registrarRutas } from './presentacion/rutas.js';

/** Variables, secretos y Durable Objects del Worker (wrangler.jsonc y el flujo Despliegue). */
export interface Entorno {
  readonly NUCLEO_URL?: string;
  readonly SECRETO_NUCLEO?: string;
  readonly WOMPI_SECRETO_EVENTOS?: string;
  /** Lo que se usa de `DurableObjectNamespace<BuzonEvento>`. */
  readonly BUZONES: {
    getByName(nombre: string): { recibir(evento: EventoRecibido): Promise<Recibo> };
  };
}

/** Nombre de este Worker: identifica sus registros y va firmado en cada petición al núcleo. */
export const SERVICIO = 'wompi-eventos';
/** La API solo acepta las llaves de prueba de Wompi (ADR-0021): con otro secreto nada coincidiría. */
const SECRETO_DE_PRUEBA = /^test_events_\S{16,}$/;
/** El núcleo le pregunta a Wompi antes de contestar. */
const TIEMPO_MAXIMO_MS = 15_000;

const registro = crearRegistroConsola(SERVICIO);

export const crearApp = (): Hono<{ Bindings: Entorno }> =>
  registrarRutas(crearAppBase<{ Bindings: Entorno }>(registro), crearRecepcion);

function crearRecepcion({ WOMPI_SECRETO_EVENTOS: secreto, BUZONES }: Entorno) {
  if (!secreto || !SECRETO_DE_PRUEBA.test(secreto)) {
    registro.escribir('error', 'Configuración inválida', {
      secretoEventos: secreto ? 'no es de prueba' : 'falta',
    });
    return null;
  }
  return new RecibirEvento(
    new ComprobadorChecksum(secreto),
    {
      dejar: (llave, evento) => BUZONES.getByName(llave).recibir(evento),
    },
    new AvisosEnRegistro(registro),
  );
}

/** Lo que hace el buzón de un evento con su propio almacenamiento. */
export const crearEntrega = (
  almacen: Almacen,
  entorno: Entorno,
  fetchNucleo: typeof fetch = fetch,
): EntregarEvento =>
  new EntregarEvento(
    new MemoriaDurable(almacen),
    crearNucleo(entorno, fetchNucleo),
    new AvisosEnRegistro(registro),
    () => Date.now(),
  );

/** Con la configuración mal puesta el evento espera guardado: se entrega cuando se corrija. */
function crearNucleo(entorno: Entorno, fetchNucleo: typeof fetch): Nucleo {
  const origen = leerOrigenNucleo(entorno.NUCLEO_URL);
  const secreto = leerSecreto(entorno.SECRETO_NUCLEO);
  if (!origen.ok || !secreto.ok) {
    registro.escribir('error', 'Configuración inválida', {
      origen: origen.ok ? 'ok' : origen.error,
      secreto: secreto.ok ? 'ok' : secreto.error,
    });
    return { avisar: () => Promise.resolve('sin-respuesta') };
  }
  return new NucleoFirmado(
    crearClienteFirmado({
      origen: origen.valor,
      secreto: secreto.valor,
      emisor: SERVICIO,
      fetch: fetchNucleo,
      tiempoMaximoMs: TIEMPO_MAXIMO_MS,
    }),
  );
}

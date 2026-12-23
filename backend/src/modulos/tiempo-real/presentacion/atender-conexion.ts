import type { WebSocket } from 'ws';
import type { AutorizarConexion } from '../aplicacion/autorizar-conexion';
import type { ConexionesVivas, Destinataria } from '../aplicacion/conexiones-vivas';
import type { Cupo } from '../aplicacion/cupos-de-red';
import { CIERRE, type EntradaTiempoReal, leerEntrada } from './protocolo';

export interface Plazos {
  /** Para mandar el primer mensaje. */
  readonly entradaMs: number;
  /** Lo máximo que dura una conexión: al volver se revisan de nuevo la sesión y el rol. */
  readonly vidaMs: number;
  readonly latidoMs: number;
}

export const PLAZOS: Plazos = { entradaMs: 5_000, vidaMs: 10 * 60_000, latidoMs: 30_000 };

/** Lo que se espera a que el otro lado conteste el cierre. ws esperaría 30 segundos, con el lugar ocupado. */
const DESPEDIDA_MS = 1_000;
/** Un equipo que no lee lo que se le manda se desconecta en vez de llenar la memoria. */
const PENDIENTE_MAXIMO = 64 * 1_024;

export interface DependenciasConexion {
  readonly autorizar: AutorizarConexion;
  readonly vivas: ConexionesVivas;
  readonly plazos: Plazos;
  readonly avisar: (mensaje: string) => void;
  /** Se pasó de un tope: queda en la cuenta que se registra cada minuto. */
  readonly contarTope: () => void;
}

/** La vida de una conexión: un mensaje de entrada, avisos de salida y nada más. */
export function atenderConexion(
  socket: WebSocket,
  cupo: Cupo,
  { autorizar, vivas, plazos, avisar, contarTope }: DependenciasConexion,
): void {
  const conexion = destinataria(socket);
  let recibioEntrada = false;
  let plazo = setTimeout(() => despedir(socket, CIERRE.SIN_SESION), plazos.entradaMs);

  const entrar = async ({ token, sedeId }: EntradaTiempoReal): Promise<void> => {
    const resultado = await autorizar.ejecutar(token, sedeId);
    // Mientras se revisaba pudo irse: agregarla ahora la dejaría contada para siempre.
    if (socket.readyState !== socket.OPEN) return;
    if (resultado.tipo !== 'suscrita') {
      const sinSesion = resultado.tipo === 'sin-sesion';
      return despedir(socket, sinSesion ? CIERRE.SIN_SESION : CIERRE.SIN_PERMISO);
    }
    if (!cupo.autorizar() || !vivas.agregar(conexion, resultado.suscripcion)) {
      contarTope();
      return despedir(socket, CIERRE.DEMASIADAS);
    }
    clearTimeout(plazo);
    plazo = setTimeout(() => despedir(socket, CIERRE.VUELVE), vidaDe(plazos.vidaMs));
    socket.send(JSON.stringify({ tipo: 'lista' }));
  };

  socket.on('message', (datos, esBinario) => {
    const entrada = recibioEntrada || esBinario ? null : leerEntrada(aTexto(datos));
    recibioEntrada = true;
    if (!entrada) return despedir(socket, CIERRE.MENSAJE_INVALIDO);
    entrar(entrada).catch((error: unknown) => {
      avisar(`No se pudo autorizar una conexión: ${error instanceof Error ? error.name : 'Error'}`);
      despedir(socket, CIERRE.FALLO);
    });
  });
  // Un mensaje demasiado grande o mal formado: ws ya manda el cierre con su código.
  socket.on('error', () => cortarPronto(socket));
  const dejarDeLatir = latir(socket, plazos.latidoMs);
  socket.on('close', () => {
    clearTimeout(plazo);
    dejarDeLatir();
    vivas.quitar(conexion);
  });
}

/** Después de un despliegue entran todas casi juntas: sin esto volverían juntas cada vez. */
const vidaDe = (maximaMs: number): number => maximaMs * (0.8 + Math.random() * 0.2);

export function despedir(socket: WebSocket, codigo: number): void {
  socket.close(codigo);
  cortarPronto(socket);
}
function cortarPronto(socket: WebSocket): void {
  const corte = setTimeout(() => socket.terminate(), DESPEDIDA_MS);
  socket.once('close', () => clearTimeout(corte));
}

const aTexto = (datos: Buffer | ArrayBuffer | Buffer[]): string =>
  Buffer.isBuffer(datos) ? datos.toString('utf8') : '';

const destinataria = (socket: WebSocket): Destinataria => ({
  avisar(tema) {
    if (socket.readyState !== socket.OPEN) return;
    if (socket.bufferedAmount > PENDIENTE_MAXIMO) return socket.terminate();
    socket.send(JSON.stringify({ tipo: 'cambio', tema }));
  },
});

/** Sin respuesta entre un latido y el siguiente, el equipo ya no está: se suelta su lugar. */
function latir(socket: WebSocket, cadaMs: number): () => void {
  let respondio = true;
  socket.on('pong', () => {
    respondio = true;
  });
  const reloj = setInterval(() => {
    if (!respondio) return socket.terminate();
    respondio = false;
    socket.ping();
  }, cadaMs);
  return () => clearInterval(reloj);
}

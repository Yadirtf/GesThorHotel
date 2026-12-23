import { type IncomingMessage, type Server, STATUS_CODES } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  type BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { WebSocketServer } from 'ws';
import { CANAL_AVISOS, type CanalAvisos } from '../../../compartido/aplicacion/puertos/avisos';
import { prefijoIp } from '../../../compartido/presentacion/red/prefijo-ip';
import { AutorizarConexion } from '../aplicacion/autorizar-conexion';
import { ConexionesVivas } from '../aplicacion/conexiones-vivas';
import { CuposDeRed } from '../aplicacion/cupos-de-red';
import { atenderConexion, despedir, PLAZOS, type Plazos } from './atender-conexion';
import { CIERRE, RUTA_TIEMPO_REAL } from './protocolo';

export interface AjustesPuerta {
  readonly origenes: readonly string[];
  readonly ipDe: (peticion: IncomingMessage) => string;
  readonly plazos?: Plazos;
}
export const AJUSTES_PUERTA = Symbol('AjustesPuerta');

const MENSAJE_MAXIMO = 4 * 1_024;
const CADA_MINUTO_MS = 60_000;

/**
 * La única puerta de WebSocket (ADR-0023). No pasa por las guardas de Nest, así que revisa aquí lo que harían ellas:
 * la ruta exacta, el origen (un navegador deja abrir un WebSocket desde cualquier página) y los topes por red.
 */
@Injectable()
export class PuertaTiempoReal implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly registro = new Logger('TiempoReal');
  private readonly vivas = new ConexionesVivas();
  private readonly cupos = new CuposDeRed(Date.now);
  private readonly origenes: ReadonlySet<string>;
  // Sin compresión: los avisos son diminutos y descomprimir lo que manda un extraño cuesta memoria.
  private readonly servidor = new WebSocketServer({
    noServer: true,
    maxPayload: MENSAJE_MAXIMO,
    perMessageDeflate: false,
  });
  private topados = 0;
  private cadaMinuto: NodeJS.Timeout | undefined;
  private dejarDeEscuchar: (() => void) | undefined;
  private cerrada = false;

  constructor(
    @Inject(HttpAdapterHost) private readonly adaptador: HttpAdapterHost,
    @Inject(AutorizarConexion) private readonly autorizar: AutorizarConexion,
    @Inject(CANAL_AVISOS) private readonly canal: CanalAvisos,
    @Inject(AJUSTES_PUERTA) private readonly ajustes: AjustesPuerta,
  ) {
    this.origenes = new Set(ajustes.origenes.map((url) => new URL(url).origin));
  }

  onApplicationBootstrap(): void {
    const http = this.adaptador.httpAdapter.getHttpServer() as Server;
    // Quien ofrece otro protocolo, como h2c, recibe su respuesta HTTP de siempre. Los tipos de Node aún no lo traen.
    Object.assign(http, { shouldUpgradeCallback: esWebSocket });
    http.on('upgrade', (peticion: IncomingMessage, canal: Duplex, inicio: Buffer) =>
      this.abrir(peticion, canal, inicio),
    );
    this.dejarDeEscuchar = this.canal.escuchar((aviso) => this.vivas.repartir(aviso));
    this.cadaMinuto = setInterval(() => this.repasar(), CADA_MINUTO_MS);
    this.cadaMinuto.unref();
  }

  /** Antes de que el servidor HTTP espere a que se vayan todos: si no, cada despliegue quedaría colgado. */
  async beforeApplicationShutdown(): Promise<void> {
    this.cerrada = true;
    clearInterval(this.cadaMinuto);
    this.dejarDeEscuchar?.();
    const abiertas = [...this.servidor.clients];
    if (abiertas.length === 0) return;
    const todasFuera = Promise.all(
      abiertas.map((socket) => new Promise((listo) => socket.once('close', listo))),
    );
    for (const socket of abiertas) despedir(socket, CIERRE.VUELVE);
    await todasFuera;
  }

  /** Sin IP ni cuenta: solo cuántas pantallas quedaron sin avisos y van a releer más seguido. */
  private repasar(): void {
    this.cupos.limpiar();
    if (this.topados > 0) {
      this.registro.warn(`${this.topados} conexiones pasaron de un tope en el último minuto`);
    }
    this.topados = 0;
  }

  private abrir(peticion: IncomingMessage, canal: Duplex, inicio: Buffer): void {
    canal.on('error', () => canal.destroy());
    const rechazo = this.revisar(peticion);
    if (rechazo) return rechazar(canal, rechazo);
    const red = prefijoIp(this.ajustes.ipDe(peticion), 'limite');
    const contarTope = (): void => void (this.topados += 1);
    const cupo = this.cupos.tomar(red, () => {
      contarTope();
      canal.destroy();
    });
    if (!cupo) {
      contarTope();
      return rechazar(canal, 429);
    }
    canal.once('close', () => cupo.soltar());
    this.servidor.handleUpgrade(peticion, canal, inicio, (socket) =>
      atenderConexion(socket, cupo, {
        autorizar: this.autorizar,
        vivas: this.vivas,
        plazos: this.ajustes.plazos ?? PLAZOS,
        avisar: (mensaje) => this.registro.warn(mensaje),
        contarTope,
      }),
    );
  }

  /** El estado HTTP con el que se rechaza, si se rechaza. */
  private revisar(peticion: IncomingMessage): number | null {
    if (this.cerrada) return 503;
    // Exacta: con algo más, como un token en la dirección, no se abre.
    if (peticion.url !== RUTA_TIEMPO_REAL) return 404;
    if (!this.origenes.has(peticion.headers.origin ?? '')) return 403;
    return null;
  }
}

const esWebSocket = ({ headers }: IncomingMessage): boolean =>
  headers.upgrade?.toLowerCase() === 'websocket';

function rechazar(canal: Duplex, estado: number): void {
  canal.end(
    `HTTP/1.1 ${estado} ${STATUS_CODES[estado] ?? ''}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
  canal.once('finish', () => canal.destroy());
}

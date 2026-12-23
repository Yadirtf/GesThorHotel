import { randomBytes, randomInt } from 'node:crypto';
import { connect } from 'node:net';
import { setTimeout as esperar } from 'node:timers/promises';
import { inject } from 'vitest';
import { WebSocket } from 'ws';

/** Apoyo de los ataques a los cambios en vivo (#85): un cliente de WebSocket que puede mentir en todo. */
export const VIVO = '/api/v1/tiempo-real';
export const LISTA = { tipo: 'lista' };
export const cambio = (tema: 'calendario' | 'limpieza') => ({ tipo: 'cambio', tema });

export interface Destino {
  /** Otra API propia de la prueba; si no, la del entorno. Siempre 127.0.0.1. */
  readonly api?: string;
  readonly ruta?: string;
  /** Reemplaza las cabeceras: sin ellas manda el origen de la app. */
  readonly cabeceras?: Record<string, string>;
  readonly desde?: string;
  readonly protocolos?: string[];
}

/** Una red propia, lejos de las de los demás archivos: abrir también tiene cupo por red. */
export const redNueva = (): string =>
  `127.${randomInt(20, 250)}.${randomInt(1, 255)}.${randomInt(1, 255)}`;

export function conectar({ api, ruta = VIVO, cabeceras, desde, protocolos }: Destino = {}) {
  const url = `${(api ?? inject('entorno').api).replace('http', 'ws')}${ruta}`;
  const socket = new WebSocket(url, protocolos ?? [], {
    headers: cabeceras ?? { Origin: inject('entorno').origen },
    localAddress: desde ?? redNueva(),
  });
  const mensajes: unknown[] = [];
  socket.on('message', (datos) => mensajes.push(JSON.parse((datos as Buffer).toString('utf8'))));
  socket.on('error', () => undefined);
  const cierre = new Promise<number>((listo) => socket.on('close', (codigo) => listo(codigo)));
  /** 101 si abrió; si no, el estado HTTP con el que se rechazó, o 0 si solo se cortó. */
  const estado = new Promise<number>((listo) => {
    socket.on('unexpected-response', (_, respuesta) => {
      listo(respuesta.statusCode ?? 0);
      socket.terminate();
    });
    socket.on('open', () => listo(101));
    socket.on('close', () => listo(0));
  });
  return {
    socket,
    mensajes,
    cierre,
    estado,
    async decir(mensaje: unknown): Promise<void> {
      await estado;
      const crudo = typeof mensaje === 'string' || Buffer.isBuffer(mensaje);
      if (socket.readyState === socket.OPEN) socket.send(crudo ? mensaje : JSON.stringify(mensaje));
    },
    /** Espera a tener `cuantos` mensajes; falla en 5 s para no colgar la prueba. */
    async hasta(cuantos: number): Promise<void> {
      for (let i = 0; mensajes.length < cuantos; i += 1) {
        if (i === 250) throw new Error(`Llegaron ${mensajes.length} de ${cuantos} mensajes`);
        await esperar(20);
      }
    },
  };
}
export type Cliente = ReturnType<typeof conectar>;

/** Manda ese primer mensaje y dice qué pasó: «lista», el código de cierre o el estado HTTP del rechazo. */
export async function alDecir(mensaje: unknown, destino?: Destino): Promise<'lista' | number> {
  const cliente = conectar(destino);
  if ((await cliente.estado) !== 101) return cliente.estado;
  await cliente.decir(mensaje);
  const lista = new Promise<'lista'>((si) => cliente.socket.once('message', () => si('lista')));
  const resultado = await Promise.race([lista, cliente.cierre]);
  cliente.socket.terminate();
  return resultado;
}

/** Una conexión suscrita; falla la prueba si no la aceptan. */
export async function suscrita(token: string, sedeId: string, destino?: Destino): Promise<Cliente> {
  const cliente = conectar(destino);
  await cliente.decir({ token, sedeId });
  const motivo = await Promise.race([cliente.hasta(1), cliente.cierre]);
  if (motivo !== undefined)
    throw new Error(`No se suscribió: ${await cliente.estado}, cierre ${motivo}`);
  return cliente;
}

/** Bytes tal cual por TCP. Devuelve lo que respondió hasta que cortó o pasó el plazo, y si cortó. */
export function crudo(partes: readonly (string | Buffer)[], plazoMs = 2_000, api?: string) {
  const { hostname, port } = new URL(api ?? inject('entorno').api);
  return new Promise<{ texto: string; bytes: Buffer; cortada: boolean; ms: number }>((listo) => {
    const inicio = Date.now();
    const recibido: Buffer[] = [];
    // allowHalfOpen: el atacante no devuelve el cierre, así se ve si la API suelta el canal sola.
    const canal = connect({
      host: hostname,
      port: Number(port),
      localAddress: redNueva(),
      allowHalfOpen: true,
    });
    const terminar = (cortada: boolean): void => {
      clearTimeout(reloj);
      canal.destroy();
      const bytes = Buffer.concat(recibido);
      listo({ texto: bytes.toString('latin1'), bytes, cortada, ms: Date.now() - inicio });
    };
    const reloj = setTimeout(() => terminar(false), plazoMs);
    canal.on('data', (parte) => recibido.push(parte));
    canal.on('error', () => terminar(true));
    canal.on('end', () => terminar(true));
    canal.on('connect', () => {
      void (async () => {
        for (const parte of partes) {
          if (canal.writable) canal.write(parte);
          await esperar(30);
        }
      })();
    });
  });
}

/** El saludo de WebSocket escrito a mano; se le puede cambiar todo. */
export const saludo = (ruta = VIVO, extra: readonly string[] = [], metodo = 'GET'): string =>
  [
    `${metodo} ${ruta} HTTP/1.1`,
    'Host: 127.0.0.1',
    'Connection: Upgrade',
    'Upgrade: websocket',
    'Sec-WebSocket-Version: 13',
    `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}`,
    `Origin: ${inject('entorno').origen}`,
    ...extra,
    '\r\n',
  ].join('\r\n');

/** Una trama de cliente (enmascarada con ceros) con cualquier primer byte. */
export function trama(primerByte: number, carga: Buffer = Buffer.alloc(0), mascara = 0x80): Buffer {
  const largo =
    carga.length < 126
      ? Buffer.from([mascara | carga.length])
      : Buffer.from([mascara | 126, carga.length >> 8, carga.length & 255]);
  return Buffer.concat([
    Buffer.from([primerByte]),
    largo,
    mascara ? Buffer.alloc(4) : Buffer.alloc(0),
    carga,
  ]);
}

export const vivoHttp = async (api = inject('entorno').api): Promise<number> =>
  (await fetch(`${api}/api/v1/salud/vivo`)).status;

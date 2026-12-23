import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { WebSocket } from 'ws';

export const ORIGEN = 'http://localhost:5173';

export async function direccion(app: INestApplication): Promise<string> {
  await app.listen(0, '127.0.0.1');
  const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
  return `ws://127.0.0.1:${port}/api/v1/tiempo-real`;
}

/** Un cliente que anota lo que llega. `estado` es el HTTP con el que se rechazó, si no se abrió. */
export function conectar(url: string, cabeceras: Record<string, string> = { Origin: ORIGEN }) {
  const socket = new WebSocket(url, { headers: cabeceras });
  const mensajes: unknown[] = [];
  let alLlegar: () => void = () => undefined;
  socket.on('message', (datos) => {
    mensajes.push(JSON.parse((datos as Buffer).toString('utf8')));
    alLlegar();
  });
  socket.on('error', () => undefined);
  const cierre = new Promise<number>((listo) => socket.on('close', (codigo) => listo(codigo)));
  const estado = new Promise<number>((listo) => {
    socket.on('unexpected-response', (_, respuesta) => {
      listo(respuesta.statusCode ?? 0);
      socket.terminate();
    });
    socket.on('open', () => listo(101));
  });
  return {
    socket,
    mensajes,
    cierre,
    estado,
    decir: async (mensaje: unknown) => {
      await estado;
      socket.send(typeof mensaje === 'string' ? mensaje : JSON.stringify(mensaje));
    },
    hasta: (cuantos: number) =>
      new Promise<void>((listo) => {
        alLlegar = () => mensajes.length >= cuantos && listo();
        alLlegar();
      }),
  };
}

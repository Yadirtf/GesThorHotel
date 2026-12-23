// ws-solo-en-tiempo-real: un módulo abre su propio WebSocket, sin los topes ni la autorización de la puerta.
import { WebSocketServer } from 'ws';

export const servidor = new WebSocketServer({ noServer: true });

import type { IncomingMessage } from 'node:http';
import type { ConfianzaProxy } from './confianza-proxy';

/**
 * La misma cuenta que hace Express con `trust proxy`, para lo que no pasa por Express (abrir un WebSocket): desde el
 * socket hacia afuera, la primera dirección en la que no se confía. Lo que escriba el cliente no sirve para elegir su IP.
 */
export function ipDelCliente(peticion: IncomingMessage, confianza: ConfianzaProxy): string {
  const reenviadas = [peticion.headers['x-forwarded-for'] ?? '']
    .flat()
    .join(',')
    .split(',')
    .map((parte) => parte.trim())
    .filter((parte) => parte !== '')
    .reverse();
  const saltos = [peticion.socket.remoteAddress ?? '', ...reenviadas];
  return (
    saltos.find((direccion, posicion) => !confianza(direccion, posicion)) ?? saltos.at(-1) ?? ''
  );
}

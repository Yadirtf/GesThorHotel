import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { crearConfianzaProxy } from '../../../src/compartido/infraestructura/red/confianza-proxy';
import { ipDelCliente } from '../../../src/compartido/infraestructura/red/ip-del-cliente';

const peticion = (socket: string, reenviada?: string): IncomingMessage =>
  ({
    socket: { remoteAddress: socket },
    headers: reenviada === undefined ? {} : { 'x-forwarded-for': reenviada },
  }) as unknown as IncomingMessage;

describe('ipDelCliente', () => {
  const render = crearConfianzaProxy('render');

  it('tras Render toma la que vio Cloudflare, no la que escribió el cliente', () => {
    expect(
      ipDelCliente(peticion('127.0.0.1', '1.2.3.4, 190.0.0.7, 162.158.1.1, 10.1.2.3'), render),
    ).toBe('190.0.0.7');
  });

  it('si falta un salto se queda con el que está, y sin proxy ignora la cabecera', () => {
    expect(ipDelCliente(peticion('127.0.0.1', '1.2.3.4, 9.9.9.9'), render)).toBe('9.9.9.9');
    expect(ipDelCliente(peticion('8.8.8.8', '1.2.3.4'), crearConfianzaProxy('ninguno'))).toBe(
      '8.8.8.8',
    );
    expect(ipDelCliente(peticion('127.0.0.1'), render)).toBe('127.0.0.1');
  });
});

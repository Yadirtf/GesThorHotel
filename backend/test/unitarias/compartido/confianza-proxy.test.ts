import { describe, expect, it } from 'vitest';
import { crearConfianzaProxy } from '../../../src/compartido/infraestructura/red/confianza-proxy';

describe('crearConfianzaProxy', () => {
  const render = crearConfianzaProxy('render');

  it.each([
    ['127.0.0.1', 0],
    ['::1', 0],
    ['::ffff:127.0.0.1', 0],
    ['10.28.177.12', 1],
    ['::ffff:10.29.215.5', 1],
    ['104.23.209.70', 2],
    ['172.70.1.1', 2],
    ['2606:4700::6810:1', 2],
  ])('confía en %s en la posición %i', (direccion, posicion) => {
    expect(render(direccion, posicion)).toBe(true);
  });

  it.each([
    ['10.0.0.1', 0, 'el balanceador no puede ocupar el lugar del proxy local'],
    ['104.23.209.70', 1, 'Cloudflare no puede ocupar el lugar del balanceador'],
    ['10.28.177.12', 2, 'una IP interna no puede ocupar el lugar de Cloudflare'],
    ['203.0.113.7', 2, 'una IP pública cualquiera no es Cloudflare'],
    ['104.23.209.70', 3, 'nunca más de 3 saltos (un Worker o WARP del atacante)'],
    ['no-es-ip', 1, 'texto que no es IP'],
    ['2001:db8::1', 1, 'IPv6 en la posición del balanceador'],
  ])('no confía en %s en la posición %i: %s', (direccion, posicion) => {
    expect(render(direccion, posicion)).toBe(false);
  });

  it('sin proxy delante no confía en nadie', () => {
    expect(crearConfianzaProxy('ninguno')('127.0.0.1', 0)).toBe(false);
  });
});

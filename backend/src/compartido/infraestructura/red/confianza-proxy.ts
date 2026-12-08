import { BlockList, isIPv4, isIPv6 } from 'node:net';
import { RANGOS_CLOUDFLARE_IPV4, RANGOS_CLOUDFLARE_IPV6 } from './rangos-cloudflare';

/** Qué hay delante de la API. `render`: medido en #51; `ninguno`: desarrollo y pruebas. */
export type ProxyDelante = 'render' | 'ninguno';

/** Firma que Express acepta en `trust proxy`: dirección y posición contando desde el socket. */
export type ConfianzaProxy = (direccion: string, posicion: number) => boolean;

function lista(rangos: readonly string[], familia: 'ipv4' | 'ipv6'): BlockList {
  const bloque = new BlockList();
  for (const rango of rangos) {
    const [red = '', prefijo = '0'] = rango.split('/');
    bloque.addSubnet(red, Number(prefijo), familia);
  }
  return bloque;
}

const local = lista(['127.0.0.0/8'], 'ipv4');
local.addAddress('::1', 'ipv6');
const internaRender = lista(['10.0.0.0/8'], 'ipv4');
const cloudflare4 = lista(RANGOS_CLOUDFLARE_IPV4, 'ipv4');
const cloudflare6 = lista(RANGOS_CLOUDFLARE_IPV6, 'ipv6');

/** Quita el prefijo IPv4 mapeado en IPv6 (::ffff:10.0.0.1 → 10.0.0.1). */
const normalizar = (direccion: string): string => direccion.replace(/^::ffff:(?=\d+\.)/i, '');

function pertenece(direccion: string, ipv4: BlockList, ipv6?: BlockList): boolean {
  const ip = normalizar(direccion);
  if (isIPv4(ip)) return ipv4.check(ip, 'ipv4');
  return isIPv6(ip) && ipv6 !== undefined && ipv6.check(ip, 'ipv6');
}

/**
 * Render (medido en #51): socket = proxy local (127.0.0.1), luego el balanceador (10.x) y luego
 * Cloudflare. Se confía en cada salto solo si está en su posición y en su rango: si falta uno,
 * se corta la cadena y la API usa esa dirección (falla cerrada), nunca lo que escriba el cliente.
 * Sin proxy delante solo se confía en loopback, para el desarrollo local.
 */
export function crearConfianzaProxy(proxy: ProxyDelante): ConfianzaProxy {
  if (proxy === 'ninguno') return () => false;
  return (direccion, posicion) => {
    if (posicion === 0) return pertenece(direccion, local, local);
    if (posicion === 1) return pertenece(direccion, internaRender);
    if (posicion === 2) return pertenece(direccion, cloudflare4, cloudflare6);
    return false;
  };
}

import { isIPv4, isIPv6 } from 'node:net';

/**
 * Recorta una IP a su red. Con IPv6 cada cliente suele tener una /64 entera y puede cambiar de dirección en cada
 * petición: los límites y el freno de acceso cuentan por /64, no por dirección. Para guardar con la sesión se
 * recorta más (IPv4 /24, IPv6 /48): basta para que la persona reconozca desde dónde entró (Ley 1581).
 */
export function prefijoIp(ip: string, uso: 'limite' | 'guardar'): string {
  const mapeada = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  const v4 = mapeada ?? ip;
  if (isIPv4(v4)) return uso === 'limite' ? v4 : `${v4.split('.').slice(0, 3).join('.')}.0/24`;
  if (!isIPv6(ip)) return 'desconocida';
  const grupos = expandir(ip).slice(0, uso === 'limite' ? 4 : 3);
  return `${grupos.join(':')}::/${uso === 'limite' ? 64 : 48}`;
}

/** Los ocho grupos de una IPv6, sin abreviar ni zona (fe80::1%eth0). */
function expandir(ip: string): string[] {
  const [izquierda = '', derecha] = (ip.split('%')[0] ?? '').toLowerCase().split('::');
  const partes = (texto: string) => (texto === '' ? [] : texto.split(':'));
  const inicio = partes(izquierda);
  const fin = derecha === undefined ? [] : partes(derecha);
  const ceros = Array<string>(8 - inicio.length - fin.length).fill('0');
  return [...inicio, ...ceros, ...fin].map((g) => g.replace(/^0+(?=.)/, ''));
}

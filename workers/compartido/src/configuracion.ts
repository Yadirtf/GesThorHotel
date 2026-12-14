import { exito, fallo, type Resultado } from '@gesthor/dominio';

export type ErrorConfiguracion = 'origen-invalido' | 'secreto-debil';

const BYTES_MINIMOS = 32;
const codificador = new TextEncoder();

/**
 * Origen del núcleo: https obligatorio (http solo para localhost en desarrollo), sin ruta, query ni
 * credenciales, para que la firma y la llave nunca viajen en claro ni a otro sitio.
 */
export function leerOrigenNucleo(valor: string | undefined): Resultado<string, ErrorConfiguracion> {
  if (!valor) return fallo('origen-invalido');
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return fallo('origen-invalido');
  }
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  const limpio = url.username === '' && url.password === '' && url.search === '' && url.hash === '';
  if (
    (url.protocol !== 'https:' && !local) ||
    !limpio ||
    (url.pathname !== '/' && url.pathname !== '')
  ) {
    return fallo('origen-invalido');
  }
  return exito(url.origin);
}

export function leerSecreto(valor: string | undefined): Resultado<string, ErrorConfiguracion> {
  return valor && codificador.encode(valor).byteLength >= BYTES_MINIMOS
    ? exito(valor)
    : fallo('secreto-debil');
}

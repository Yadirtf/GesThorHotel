import { ALFABETO_CROCKFORD } from './base32';

/**
 * Verificación en dos pasos (#62, RFC 6238): pasos de 30 s y códigos de 6 cifras con SHA-1, que es lo que
 * leen todas las apps (Google Authenticator, Microsoft Authenticator, Authy…). Se acepta un paso a cada lado
 * por la hora del teléfono, nunca uno igual o anterior al último aceptado.
 */
export const SEGUNDOS_PASO = 30;
export const CIFRAS_CODIGO = 6;
export const TOLERANCIA_PASOS = 1;
export const CANTIDAD_CODIGOS_RECUPERACION = 10;
/** Caracteres de un código de recuperación: 16 en Crockford son 80 bits al azar. */
export const LARGO_CODIGO_RECUPERACION = 16;
/** Cómo aparece en la app del teléfono. */
export const EMISOR_TOTP = 'GesThor';

export const pasoDe = (fecha: Date): number => Math.floor(fecha.getTime() / 1000 / SEGUNDOS_PASO);

/** Pasos a probar, del más probable al menos: el actual y uno a cada lado, solo posteriores al último. */
export function pasosCandidatos(actual: number, ultimo: number | null): number[] {
  const pasos = [actual];
  for (let d = 1; d <= TOLERANCIA_PASOS; d++) pasos.push(actual - d, actual + d);
  return pasos.filter((paso) => ultimo === null || paso > ultimo);
}

const CODIGO_APP = new RegExp(`^\\d{${CIFRAS_CODIGO}}$`);

/** El código de la app sin espacios ni guiones ("123 456" sirve); null si no son 6 cifras. */
export function leerCodigoApp(texto: string): string | null {
  const limpio = texto.replace(/[\s-]/g, '');
  return CODIGO_APP.test(limpio) ? limpio : null;
}

/**
 * Un código de recuperación como lo escribe una persona: sin espacios ni guiones, en mayúsculas, y con las
 * letras que se confunden llevadas a su cifra (I y L son 1, O es 0). null si no puede ser uno.
 */
export function leerCodigoRecuperacion(texto: string): string | null {
  const limpio = texto.replace(/[\s-]/g, '').toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  if (limpio.length !== LARGO_CODIGO_RECUPERACION) return null;
  return [...limpio].every((c) => ALFABETO_CROCKFORD.includes(c)) ? limpio : null;
}

/** XXXX-XXXX-XXXX-XXXX: en grupos de cuatro se copia y se dicta sin perderse. */
export const formatearCodigoRecuperacion = (codigo: string): string =>
  codigo.match(/.{1,4}/g)?.join('-') ?? codigo;

/** Enlace otpauth:// que lee la app al escanear el QR (formato de Google Authenticator). */
export function uriInscripcion(secretoBase32: string, cuenta: string): string {
  const etiqueta = encodeURIComponent(`${EMISOR_TOTP}:${cuenta}`);
  const parametros = new URLSearchParams({
    secret: secretoBase32,
    issuer: EMISOR_TOTP,
    algorithm: 'SHA1',
    digits: String(CIFRAS_CODIGO),
    period: String(SEGUNDOS_PASO),
  });
  return `otpauth://totp/${etiqueta}?${parametros.toString()}`;
}

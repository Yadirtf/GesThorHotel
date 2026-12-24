import { leerDocumento } from '@gesthor/dominio';

/** Lo único que se usa del código de la cédula. */
export interface CedulaLeida {
  readonly numero: string;
  readonly nombres: string;
  readonly apellidos: string;
}

const MARCA = 'PubDSK_';
const MAYORIA_DE_EDAD = 18;
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

/** «MARÍA DE LOS ÁNGELES» se lee mejor como lo escribiría recepción. */
const comoSeEscribe = (texto: string): string =>
  texto
    .toLocaleLowerCase('es-CO')
    .split(' ')
    .map((palabra, i) =>
      i > 0 && PARTICULAS.has(palabra)
        ? palabra
        : palabra.replace(/^\p{L}/u, (inicial) => inicial.toLocaleUpperCase('es-CO')),
    )
    .join(' ');

/** Un campo de ancho fijo, relleno con bytes en cero. null si trae algo que no es de un nombre. */
function nombreEn(codigo: string, desde: number, hasta: number): string | null {
  const texto = codigo
    .slice(desde, hasta)
    .split('\0', 1)
    .join('')
    .split(' ')
    .filter(Boolean)
    .join(' ');
  return /^[\p{L} .'-]*$/u.test(texto) ? texto : null;
}

/** `AAAAMMDD`. La tarjeta de identidad de un menor puede traer un código parecido, y no es una cédula. */
function esMayor(nacimiento: string, hoy: Date): boolean {
  if (!/^\d{8}$/.test(nacimiento)) return false;
  const cumple = Number(nacimiento) + MAYORIA_DE_EDAD * 10_000;
  return cumple <= hoy.getFullYear() * 10_000 + (hoy.getMonth() + 1) * 100 + hoy.getDate();
}

/**
 * El código de barras del reverso de la cédula amarilla. La Registraduría no publica su forma: estas posiciones son las
 * que usan los lectores conocidos, así que ante cualquier duda no se lee. La huella y lo demás que trae se descartan
 * aquí mismo.
 */
export function leerCodigoCedula(codigo: string, hoy = new Date()): CedulaLeida | null {
  if (!codigo.slice(0, 48).includes(MARCA)) return null;
  const cifras = codigo.slice(48, 58);
  const documento = /^\d{10}$/.test(cifras) ? leerDocumento('cc', cifras.replace(/^0+/, '')) : null;
  const partes = [
    nombreEn(codigo, 104, 127),
    nombreEn(codigo, 127, 150),
    nombreEn(codigo, 58, 81),
    nombreEn(codigo, 81, 104),
  ];
  if (!documento || !esMayor(codigo.slice(152, 160), hoy)) return null;
  if (partes.includes(null) || !partes[0] || !partes[2]) return null;
  const unir = (desde: number) =>
    comoSeEscribe(
      partes
        .slice(desde, desde + 2)
        .filter(Boolean)
        .join(' '),
    );
  return { numero: documento.numero, nombres: unir(0), apellidos: unir(2) };
}

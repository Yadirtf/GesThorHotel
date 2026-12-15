import FILTRADAS from './datos/contrasenas-filtradas.json';

/**
 * Las obvias en español y del sector hotelero, que no salen en las listas de filtraciones en inglés.
 */
const PROPIAS = [
  '1234567890',
  '12345678910',
  '123456789a',
  '0123456789',
  '0987654321',
  '1111111111',
  '1q2w3e4r5t',
  '1qaz2wsx3edc',
  'qwertyuiop',
  'asdfghjkl1',
  'zxcvbnm123',
  'password123',
  'password1234',
  'passw0rd123',
  'iloveyou123',
  'abcdefghij',
  'abc1234567',
  'qwerty12345',
  'qwerty123456',
  'administrador',
  'administrator',
  'contraseña',
  'contraseña1',
  'contraseña123',
  'contrasena123',
  'micontraseña',
  'colombia123',
  'colombia2024',
  'colombia2025',
  'colombia2026',
  'bogota12345',
  'medellin123',
  'cartagena123',
  'hotel12345',
  'hotel123456',
  'hotelero123',
  'recepcion123',
  'recepcion2026',
  'gesthor123',
  'gesthorhotel',
  'gesthor2026',
  'bienvenido1',
  'bienvenido123',
  'tequiero123',
];

/**
 * Contraseñas que se rechazan (ADR-0012), en minúsculas: se comparan sin mayúsculas.
 * `datos/contrasenas-filtradas.json` son las de 10 a 128 caracteres ASCII de las 100 000 más usadas según el
 * NCSC del Reino Unido (Have I Been Pwned, publicada en SecLists como 100k-most-used-passwords-NCSC.txt). Las
 * de menos de 10 ya las rechaza el largo mínimo. Para actualizarla, repetir ese filtro sobre la lista nueva.
 */
export const CONTRASENAS_COMUNES: ReadonlySet<string> = new Set([...FILTRADAS, ...PROPIAS]);

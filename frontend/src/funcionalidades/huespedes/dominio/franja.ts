/**
 * La franja de letras y signos `<` de los documentos de viaje (OACI 9303). La tarjeta trae tres renglones de 30 y el
 * pasaporte dos de 44; los dos comprueban sus números con dígitos de control.
 */
export type Franja = readonly string[];

const PESOS = [7, 3, 1] as const;

/** Lo que vale cada signo en la suma. Dos con la misma última cifra, como 6 y G, dan el mismo dígito. */
export const valor = (signo: string): number =>
  signo === '<' ? 0 : /\d/.test(signo) ? Number(signo) : signo.charCodeAt(0) - 55;

/** El dígito que le corresponde a un texto. */
export const digitoDe = (texto: string): string =>
  String(Array.from(texto).reduce((n, s, i) => n + valor(s) * (PESOS[i % 3] ?? 0), 0) % 10);

/** El texto entre dos lugares, y su dígito justo después. */
const cuadra = (linea: string, desde: number, hasta: number): boolean =>
  digitoDe(linea.slice(desde, hasta)) === linea.charAt(hasta);

export const esTarjeta = (franja: Franja): boolean =>
  franja.length === 3 && franja.every((linea) => /^[A-Z0-9<]{30}$/.test(linea));

export const esPasaporte = (franja: Franja): boolean =>
  franja.length === 2 && franja.every((linea) => /^[A-Z0-9<]{44}$/.test(linea));

/** Si se leyó sin errores todo lo que tiene dígito. Los nombres no lo tienen. */
export function franjaCuadra(franja: Franja): boolean {
  const [una = '', dos = ''] = franja;
  if (esTarjeta(franja)) {
    const todo = una.slice(5) + dos.slice(0, 7) + dos.slice(8, 15) + dos.slice(18, 29);
    return (
      cuadra(una, 5, 14) &&
      cuadra(dos, 0, 6) &&
      cuadra(dos, 8, 14) &&
      digitoDe(todo) === dos.charAt(29)
    );
  }
  if (!esPasaporte(franja)) return false;
  const todo = dos.slice(0, 10) + dos.slice(13, 20) + dos.slice(21, 43);
  // Sin dato opcional, su dígito puede ir en blanco.
  const opcional = cuadra(dos, 28, 42) || /^<+$/.test(dos.slice(28, 43));
  return (
    cuadra(dos, 0, 9) &&
    cuadra(dos, 13, 19) &&
    cuadra(dos, 21, 27) &&
    opcional &&
    digitoDe(todo) === dos.charAt(43)
  );
}

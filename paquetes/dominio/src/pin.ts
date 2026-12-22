const ASCENDENTE = '01234567890123456789';
const DESCENDENTE = '98765432109876543210';

/**
 * Los PIN de 6 cifras que alguien prueba primero: una o dos cifras (111111, 010101), seguidas aunque den la vuelta
 * (123456, 890123), un bloque de tres repetido (123123) o tres parejas (112233).
 */
export const esPinObvio = (pin: string): boolean =>
  new Set(pin).size <= 2 ||
  ASCENDENTE.includes(pin) ||
  DESCENDENTE.includes(pin) ||
  pin.slice(0, 3) === pin.slice(3) ||
  /^(\d)\1(\d)\2(\d)\3$/.test(pin);

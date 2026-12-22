import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';

export type ErrorPinInvalido = ErrorDominio<'pin.invalido'>;

const SEIS_CIFRAS = /^\d{6}$/;
const ASCENDENTE = '01234567890';
const DESCENDENTE = [...ASCENDENTE].reverse().join('');

/** 111111, 123456 o 654321: lo primero que alguien prueba en los cinco intentos que tiene. */
const esObvio = (pin: string): boolean =>
  /^(\d)\1{5}$/.test(pin) || ASCENDENTE.includes(pin) || DESCENDENTE.includes(pin);

/** Un PIN nuevo (#66): seis cifras exactas y que no sea de los que se adivinan primero. */
export function leerPinNuevo(texto: string): Resultado<string, ErrorPinInvalido> {
  if (!SEIS_CIFRAS.test(texto)) {
    return fallo(errorDominio('pin.invalido', 'Escribe 6 números'));
  }
  if (esObvio(texto)) {
    return fallo(
      errorDominio('pin.invalido', 'Es muy fácil de adivinar. Evita números seguidos o repetidos'),
    );
  }
  return exito(texto);
}

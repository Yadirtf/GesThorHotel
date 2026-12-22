import {
  type ErrorDominio,
  type Resultado,
  errorDominio,
  esPinObvio,
  exito,
  fallo,
} from '@gesthor/dominio';

export type ErrorPinInvalido = ErrorDominio<'pin.invalido'>;

const SEIS_CIFRAS = /^\d{6}$/;

/** Un PIN nuevo (#66): seis cifras exactas y que no sea de los que se adivinan primero. */
export function leerPinNuevo(texto: string): Resultado<string, ErrorPinInvalido> {
  if (!SEIS_CIFRAS.test(texto)) {
    return fallo(errorDominio('pin.invalido', 'Escribe 6 números'));
  }
  if (esPinObvio(texto)) {
    return fallo(
      errorDominio('pin.invalido', 'Es muy fácil de adivinar. Evita números seguidos o repetidos'),
    );
  }
  return exito(texto);
}

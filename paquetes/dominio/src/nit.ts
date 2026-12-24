import { type ErrorDominio, errorDominio } from './error-dominio.js';
import { type Resultado, exito, fallo } from './resultado.js';

export type ErrorNit = ErrorDominio<'nit.formato_invalido' | 'nit.digito_invalido'>;

/** Pesos de la DIAN para el dígito de verificación, del dígito de las unidades hacia la izquierda. */
const PESOS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const;
const BASE_VALIDA = /^[1-9]\d{5,14}$/;
/** Acepta "900373913-4", "900.373.913-4", "900373913 4" o la base sola "900373913". */
const SEPARADORES = /[.\s]/g;
/**
 * El dígito de verificación, si va separado con un espacio: sin esto quedaría pegado a la base, como otro NIT.
 * Basta con mirar un espacio (los demás se quitan después) y así una entrada larga no la vuelve lenta.
 */
const DIGITO_APARTE = /\s(\d)$/;

/** Dígito de verificación de una base de NIT (solo dígitos). La base ya debe estar validada. */
export function digitoVerificacion(base: string): number {
  let suma = 0;
  for (let i = 0; i < base.length; i++) {
    suma += Number(base[base.length - 1 - i]) * (PESOS[i] as number);
  }
  const resto = suma % 11;
  return resto > 1 ? 11 - resto : resto;
}

/**
 * NIT colombiano con su dígito de verificación (DV). Se guarda la base sin puntos; el DV se
 * recalcula siempre, así que un NIT válido nunca trae un DV equivocado.
 */
export class Nit {
  private constructor(
    readonly base: string,
    readonly digito: number,
  ) {
    Object.freeze(this);
  }

  /**
   * Lee lo que escribe una persona. Si trae DV, debe coincidir; si no lo trae, se calcula.
   * El mensaje nunca copia la entrada.
   */
  static deTexto(texto: string): Resultado<Nit, ErrorNit> {
    const limpio = texto.trim().replace(DIGITO_APARTE, '-$1').replace(SEPARADORES, '');
    if (limpio.length > 20) return fallo(formatoInvalido());
    const [base = '', dv, ...resto] = limpio.split('-');
    const dvMalFormado = dv !== undefined && !/^\d$/.test(dv);
    if (resto.length > 0 || dvMalFormado || !BASE_VALIDA.test(base))
      return fallo(formatoInvalido());
    const esperado = digitoVerificacion(base);
    if (dv !== undefined && dv !== String(esperado)) {
      return fallo(
        errorDominio('nit.digito_invalido', 'El dígito de verificación no corresponde al NIT'),
      );
    }
    return exito(new Nit(base, esperado));
  }

  /** "900373913-4": la forma en que se guarda y se muestra. */
  aTexto(): string {
    return `${this.base}-${String(this.digito)}`;
  }

  /** "900.373.913-4": para leerlo en pantalla. */
  aTextoLegible(): string {
    return `${this.base.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${String(this.digito)}`;
  }

  esIgualA(otro: Nit): boolean {
    return this.base === otro.base;
  }

  toJSON(): string {
    return this.aTexto();
  }
}

const formatoInvalido = (): ErrorNit =>
  errorDominio('nit.formato_invalido', 'El NIT debe tener entre 6 y 15 dígitos, sin letras');

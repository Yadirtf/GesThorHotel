import { digitoVerificacion, Nit } from '@gesthor/dominio';

/**
 * Lo que el campo NIT muestra mientras se escribe: el dígito de verificación calculado, o por qué
 * el número todavía no sirve. Así la persona confirma su NIT contra el RUT sin enviar nada.
 */
export type VistaNit =
  | { readonly estado: 'vacio' }
  | { readonly estado: 'incompleto' }
  | { readonly estado: 'valido'; readonly legible: string; readonly digito: number }
  | { readonly estado: 'digito-incorrecto'; readonly esperado: number };

const SEPARADORES = /[.\s]/g;

export function verNit(texto: string): VistaNit {
  const limpio = texto.trim();
  if (limpio === '') return { estado: 'vacio' };
  const nit = Nit.deTexto(limpio);
  if (nit.ok) {
    return {
      estado: 'valido',
      legible: nit.valor.aTextoLegible(),
      digito: nit.valor.digito,
    };
  }
  if (nit.error.codigo === 'nit.digito_invalido') {
    // Nit ya validó que la base son solo dígitos: aquí solo falla el DV escrito.
    const base = limpio.replace(SEPARADORES, '').split('-')[0] ?? '';
    return { estado: 'digito-incorrecto', esperado: digitoVerificacion(base) };
  }
  return { estado: 'incompleto' };
}

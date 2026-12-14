import { digitoVerificacion, Nit } from '@gesthor/dominio';

/**
 * Lo que el campo NIT muestra mientras se escribe: el dígito de verificación calculado, o por qué
 * el número todavía no sirve. Así la persona confirma su NIT contra el RUT sin enviar nada.
 */
export type VistaNit =
  | { readonly estado: 'vacio' }
  | { readonly estado: 'incompleto' }
  | {
      readonly estado: 'valido';
      readonly legible: string;
      readonly digito: number;
      /** Si el último dígito parece el de verificación pegado: el NIT que quedaría al quitarlo. */
      readonly sinUltimoDigito?: string;
    }
  | { readonly estado: 'digito-incorrecto'; readonly esperado: number };

const SEPARADORES = /[.\s]/g;

export function verNit(texto: string): VistaNit {
  const limpio = texto.trim();
  if (limpio === '') return { estado: 'vacio' };
  const nit = Nit.deTexto(limpio);
  if (nit.ok) {
    const pegado = dvPegado(nit.valor.base);
    return {
      estado: 'valido',
      legible: nit.valor.aTextoLegible(),
      digito: nit.valor.digito,
      ...(pegado ? { sinUltimoDigito: pegado } : {}),
    };
  }
  if (nit.error.codigo === 'nit.digito_invalido') {
    // Nit ya validó que la base son solo dígitos: aquí solo falla el DV escrito.
    const base = limpio.replace(SEPARADORES, '').split('-')[0] ?? '';
    return { estado: 'digito-incorrecto', esperado: digitoVerificacion(base) };
  }
  return { estado: 'incompleto' };
}

/**
 * En el teclado numérico del celular no hay guion: quien copia "900373913-4" escribe "9003739134". Si el
 * último dígito es justo el DV de los anteriores, lo más probable es eso. No se corrige solo: hay NIT de
 * 10 dígitos legítimos, así que solo se pregunta.
 */
function dvPegado(base: string): string | undefined {
  if (base.length !== 10) return undefined;
  const nueve = base.slice(0, 9);
  if (String(digitoVerificacion(nueve)) !== base.slice(9)) return undefined;
  const nit = Nit.deTexto(nueve);
  return nit.ok ? nit.valor.aTextoLegible() : undefined;
}

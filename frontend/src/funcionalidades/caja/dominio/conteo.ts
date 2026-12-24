import { Dinero } from '@gesthor/dominio';

import { type Medio, MEDIOS } from '@/compartido/dominio/medios-pago';

import type { Conteo } from './caja';

/** Lo que se escribe al contar: solo cifras por medio. Vacío no es cero: hay que decirlo. */
export type ConteoEscrito = Readonly<Record<Medio, string>>;
export const SIN_CONTAR: ConteoEscrito = {
  efectivo: '',
  tarjeta: '',
  nequi: '',
  transferencia: '',
};

/** Los que pueden quedar en contra. En el cajón no hay menos que nada. */
export const PUEDEN_IR_EN_CONTRA = ['tarjeta', 'nequi', 'transferencia'] as const;

export const sinContar = (escrito: ConteoEscrito): readonly Medio[] =>
  MEDIOS.filter((medio) => escrito[medio] === '');

export const hayAlgo = (escrito: ConteoEscrito): boolean =>
  sinContar(escrito).length < MEDIOS.length;

/** null: falta alguno. */
export function conteoDe(escrito: ConteoEscrito, enContra: ReadonlySet<Medio>): Conteo | null {
  if (sinContar(escrito).length > 0) return null;
  const de = (medio: Medio): Dinero => {
    const valor = Dinero.dePesos(BigInt(escrito[medio]));
    return enContra.has(medio) ? valor.negar() : valor;
  };
  return {
    efectivo: de('efectivo'),
    tarjeta: de('tarjeta'),
    nequi: de('nequi'),
    transferencia: de('transferencia'),
  };
}

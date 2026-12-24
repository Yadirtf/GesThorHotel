/** Con qué se paga o se devuelve en el hotel. */
export const MEDIOS = ['efectivo', 'tarjeta', 'nequi', 'transferencia'] as const;
export type Medio = (typeof MEDIOS)[number];

export const TEXTO_MEDIO: Readonly<Record<Medio, string>> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  nequi: 'Nequi',
  transferencia: 'Transferencia',
};

/** En medio de una frase: «efectivo», pero «Nequi». */
export const medioEnFrase = (medio: Medio): string =>
  medio === 'nequi' ? 'Nequi' : TEXTO_MEDIO[medio].toLowerCase();

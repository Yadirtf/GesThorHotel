/** Documentos con los que se registra un adulto (#72). El de otro país y los de menores llegan con el check-in (#98). */
export const TIPOS_DOCUMENTO = ['cc', 'ce', 'ppt', 'pasaporte'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export interface Documento {
  readonly tipo: TipoDocumento;
  /** Normalizado: la misma persona escrita de dos formas es la misma. */
  readonly numero: string;
}

const SOLO_CIFRAS = /^[1-9]\d{2,9}$/;
const FORMA: Readonly<Record<TipoDocumento, RegExp>> = {
  cc: SOLO_CIFRAS,
  ce: SOLO_CIFRAS,
  ppt: SOLO_CIFRAS,
  pasaporte: /^(?=[A-Z]*\d)[A-Z0-9]{5,15}$/,
};

/** Sin puntos, espacios ni guiones, y en mayúsculas. Un lector puede rellenar la cédula con ceros; el pasaporte no. */
export function leerDocumento(tipo: TipoDocumento, texto: string): Documento | null {
  const limpio = texto
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\s.\-‐-―]/g, '');
  const numero = tipo === 'pasaporte' ? limpio : limpio.replace(/^0+/, '');
  return FORMA[tipo].test(numero) ? { tipo, numero } : null;
}

/** Los documentos que podría ser un número escrito sin decir el tipo. */
export const documentosPosibles = (texto: string): readonly Documento[] =>
  TIPOS_DOCUMENTO.flatMap((tipo) => leerDocumento(tipo, texto) ?? []);

/** Lo que se muestra sin revelarlo: el final, más corto si el número lo es. */
export const finalDe = ({ numero }: Documento): string => numero.slice(numero.length < 8 ? -2 : -4);

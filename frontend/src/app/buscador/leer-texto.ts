const PREFIJO =
  /^(?:(hab(?:itaci[oó]n)?|cuarto)|(res(?:erva)?))\b[.\s]*(?:n[°º.]\s*)?(?=#?\s*\d)/iu;

export interface TextoLeido {
  /** Lo que se le pregunta a cada funcionalidad. */
  readonly texto: string;
  /** «Hab 305» o «reserva 1042»: ya dijo qué busca. */
  readonly solo: 'habitacion' | 'reserva' | null;
}

/** Lo escrito, como se dice en recepción. */
export function leerTexto(escrito: string): TextoLeido {
  const texto = escrito.trim().replace(/\s+/g, ' ');
  const prefijo = PREFIJO.exec(texto);
  if (!prefijo) return { texto, solo: null };
  return { texto: texto.slice(prefijo[0].length), solo: prefijo[1] ? 'habitacion' : 'reserva' };
}

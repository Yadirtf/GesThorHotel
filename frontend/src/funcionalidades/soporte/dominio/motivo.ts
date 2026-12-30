export const MINIMO_MOTIVO = 10;
export const MAXIMO_MOTIVO = 200;

const LETRA_O_NUMERO = /[\p{L}\p{N}]/gu;
/** Lo mismo que rechaza la API: controles, saltos, marcas invisibles y rellenos que no se dibujan. */
const NO_SE_VE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/u;

/** Qué corregir del motivo, o undefined si sirve. Lo lee el dueño del hotel y no se puede borrar (ADR-0044). */
export function validarMotivo(texto: string): string | undefined {
  const motivo = texto.trim();
  if (NO_SE_VE.test(motivo)) return 'Quita los caracteres raros: escríbelo de nuevo en una línea';
  const sobran = Array.from(motivo).length - MAXIMO_MOTIVO;
  if (sobran > 0) return `Máximo ${MAXIMO_MOTIVO} letras; te sobran ${sobran}`;
  return (motivo.match(LETRA_O_NUMERO)?.length ?? 0) < MINIMO_MOTIVO
    ? `Cuenta un poco más: al menos ${MINIMO_MOTIVO} letras o números`
    : undefined;
}

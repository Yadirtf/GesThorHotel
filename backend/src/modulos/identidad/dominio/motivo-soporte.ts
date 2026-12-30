export const MINIMO_MOTIVO = 10;
export const MAXIMO_MOTIVO = 200;

const LETRA_O_NUMERO = /[\p{L}\p{N}]/gu;
/**
 * Controles, saltos, marcas invisibles o de dirección, y rellenos que cuentan como letra y no se dibujan: cambiarían cómo lo
 * lee el hotel. La base (0069) repite lo peor.
 */
const NO_SE_VE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/u;

/** El motivo lo lee el hotel y no se puede borrar (ADR-0044): null si no dice nada o no se leería bien. */
export function leerMotivo(texto: string): string | null {
  const motivo = texto.trim();
  if (NO_SE_VE.test(motivo) || [...motivo].length > MAXIMO_MOTIVO) return null;
  return (motivo.match(LETRA_O_NUMERO)?.length ?? 0) < MINIMO_MOTIVO ? null : motivo;
}

/** Tonos de estado compartidos por insignias y avisos. */
export type Tono = 'exito' | 'info' | 'advertencia' | 'peligro' | 'neutro';

/**
 * Cada tono combina colores y un símbolo: el estado nunca depende solo del color
 * (WCAG 1.4.1). Los símbolos son decorativos; el texto lleva el significado.
 */
export const estilosTono: Record<Tono, { readonly clases: string; readonly simbolo: string }> = {
  exito: { clases: 'bg-exito-fondo text-exito-texto', simbolo: '●' },
  info: { clases: 'bg-info-fondo text-info-texto', simbolo: 'ℹ' },
  advertencia: { clases: 'bg-advertencia-fondo text-advertencia-texto', simbolo: '▲' },
  peligro: { clases: 'bg-peligro-fondo text-peligro-texto', simbolo: '■' },
  neutro: { clases: 'bg-superficie-alterna text-texto-suave', simbolo: '○' },
};

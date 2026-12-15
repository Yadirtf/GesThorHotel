import type { NombreIcono } from './iconos';

/** Tonos de estado compartidos por insignias y avisos. */
export type Tono = 'exito' | 'info' | 'advertencia' | 'peligro' | 'neutro';

/**
 * Cada tono combina colores y un icono: el estado nunca depende solo del color
 * (WCAG 1.4.1). Los iconos son decorativos; el texto lleva el significado.
 */
export const estilosTono: Record<Tono, { readonly clases: string; readonly icono: NombreIcono }> = {
  exito: { clases: 'bg-exito-fondo text-exito-texto', icono: 'exito' },
  info: { clases: 'bg-info-fondo text-info-texto', icono: 'info' },
  advertencia: { clases: 'bg-advertencia-fondo text-advertencia-texto', icono: 'alerta' },
  peligro: { clases: 'bg-peligro-fondo text-peligro-texto', icono: 'error' },
  neutro: { clases: 'bg-superficie-alterna text-texto-suave', icono: 'neutro' },
};

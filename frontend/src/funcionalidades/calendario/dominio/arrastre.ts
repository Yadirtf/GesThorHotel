import { diasEntre, type Fecha, sumarDias } from '@gesthor/dominio';

interface Noches {
  readonly entrada: Fecha;
  readonly salida: Fecha;
}

/** De dónde se tomó: del centro se mueve entera; de un borde solo cambia ese día. */
export type Agarre = 'entera' | 'llegada' | 'salida';

/** El borde que se puede tomar, en píxeles. En una reserva corta, a lo sumo un cuarto: el centro nunca se pierde. */
const BORDE_PX = 12;

export function agarreEn(
  desdeIzquierda: number,
  ancho: number,
  {
    vieneDeAntes,
    sigueDespues,
  }: { readonly vieneDeAntes: boolean; readonly sigueDespues: boolean },
): Agarre {
  const borde = Math.min(BORDE_PX, ancho / 4);
  // Un borde cortado por lo que se ve no es el día en que llega ni el que sale.
  if (desdeIzquierda <= borde && !vieneDeAntes) return 'llegada';
  if (desdeIzquierda >= ancho - borde && !sigueDespues) return 'salida';
  return 'entera';
}

/** Las noches que quedarían al correrla esos días, sin salirse de lo que se puede: ni ayer, ni sin noches. */
export function nochesAlMover(
  { entrada, salida, alojado = false }: Noches & { readonly alojado?: boolean },
  agarre: Agarre,
  dias: number,
  hoy: Fecha,
): Noches {
  const empezo = alojado || entrada < hoy;
  if (agarre === 'salida') {
    // Si ya durmió ahí, solo se puede quedar más.
    const minima = empezo ? 0 : 1 - diasEntre(entrada, salida);
    return { entrada, salida: sumarDias(salida, Math.max(dias, minima)) };
  }
  if (empezo) return { entrada, salida };
  const hastaHoy = diasEntre(entrada, hoy);
  if (agarre === 'entera') {
    const mueve = Math.max(dias, hastaHoy);
    return { entrada: sumarDias(entrada, mueve), salida: sumarDias(salida, mueve) };
  }
  const maximo = diasEntre(entrada, salida) - 1;
  return { entrada: sumarDias(entrada, Math.min(maximo, Math.max(dias, hastaHoy))), salida };
}

/** Qué parte de lo que se ve ocupan esas noches, de 0 a 1. Se llega y se sale a mitad del día. */
export function franjaDe(
  { entrada, salida }: Noches,
  { desde, hasta }: { readonly desde: Fecha; readonly hasta: Fecha },
): { readonly inicio: number; readonly fin: number } {
  const dias = diasEntre(desde, hasta);
  const en = (fecha: Fecha) => Math.min(1, Math.max(0, (diasEntre(desde, fecha) + 0.5) / dias));
  return { inicio: en(entrada), fin: en(salida) };
}

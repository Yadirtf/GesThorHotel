import { sumarDiasHabiles } from './dias-habiles.js';
import { diasEntre, type Fecha } from './fecha.js';

const DIAS_DE_RETRACTO = 5;

/**
 * Hasta qué día puede arrepentirse sin costo quien compra una estadía a distancia (Ley 1480 de 2011, art. 47): el quinto
 * día hábil después de la venta, sin pasar del día de entrada. null: la estadía empieza antes de cinco días y no hay retracto.
 */
export function finDeRetracto(venta: Fecha, entrada: Fecha): Fecha | null {
  if (diasEntre(venta, entrada) < DIAS_DE_RETRACTO) return null;
  const quinto = sumarDiasHabiles(venta, DIAS_DE_RETRACTO);
  return quinto < entrada ? quinto : entrada;
}

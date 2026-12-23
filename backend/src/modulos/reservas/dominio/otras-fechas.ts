import { diasEntre, type Fecha, sumarDias } from '@gesthor/dominio';
import { minimaIncumplida, type NochesConMinimo } from './estancia-minima';
import { type Noches, vendiblesDesde } from './noches';

/** Cuántos días antes y después se busca. */
export const DIAS_CERCANOS = 15;
/** Una estadía más larga casi nunca cabe corrida unos días. */
const MAXIMO_NOCHES_CORRIDAS = 30;

export interface Ocupacion extends Noches {
  readonly habitacionId: string;
}
/** Las habitaciones que se podrían ofrecer esas noches, estén libres o no. */
export interface Candidata extends Noches {
  readonly habitaciones: readonly string[];
}

/** Las noches donde puede caer una alternativa; null si la estadía es muy larga para correrla. */
export function ventanaCercana({ entrada, salida }: Noches): Noches | null {
  if (diasEntre(entrada, salida) > MAXIMO_NOCHES_CORRIDAS) return null;
  return { entrada: sumarDias(entrada, -DIAS_CERCANOS), salida: sumarDias(salida, DIAS_CERCANOS) };
}

/** Las mismas noches corridas, de la más cercana a la más lejana: desde hoy y solo donde cumplen su mínimo. */
export function fechasCercanas(
  { entrada, salida }: Noches,
  hoy: Fecha,
  minimos: readonly NochesConMinimo[],
): readonly Noches[] {
  return Array.from({ length: DIAS_CERCANOS }, (_, i) => [-(i + 1), i + 1])
    .flat()
    .map((dias) => ({ entrada: sumarDias(entrada, dias), salida: sumarDias(salida, dias) }))
    .filter(
      (corridas) =>
        corridas.entrada >= hoy &&
        vendiblesDesde(corridas, hoy).ok &&
        minimaIncumplida(corridas, hoy, minimos) === null,
    );
}

/** De las candidatas, en orden de cercanía, la primera con algo libre antes de lo pedido y la primera después. */
export function otrasFechas(
  pedidas: Noches,
  candidatas: readonly Candidata[],
  ocupaciones: readonly Ocupacion[],
): readonly Noches[] {
  const porHabitacion = new Map<string, Ocupacion[]>();
  for (const o of ocupaciones) {
    const suyas = porHabitacion.get(o.habitacionId);
    if (suyas) suyas.push(o);
    else porHabitacion.set(o.habitacionId, [o]);
  }
  const hayLibre = ({ entrada, salida, habitaciones }: Candidata): boolean =>
    habitaciones.some((id) =>
      (porHabitacion.get(id) ?? []).every((o) => o.salida <= entrada || o.entrada >= salida),
    );
  const antes = candidatas.find((c) => c.entrada < pedidas.entrada && hayLibre(c));
  const despues = candidatas.find((c) => c.entrada > pedidas.entrada && hayLibre(c));
  return [antes, despues].flatMap((c) => (c ? [{ entrada: c.entrada, salida: c.salida }] : []));
}

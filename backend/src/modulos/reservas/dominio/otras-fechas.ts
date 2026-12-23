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

/** Las noches donde puede caer una alternativa; null si la estadía es muy larga para correrla. */
export function ventanaCercana({ entrada, salida }: Noches): Noches | null {
  if (diasEntre(entrada, salida) > MAXIMO_NOCHES_CORRIDAS) return null;
  return { entrada: sumarDias(entrada, -DIAS_CERCANOS), salida: sumarDias(salida, DIAS_CERCANOS) };
}

/**
 * Las mismas noches corridas a la fecha libre más cercana, una antes (nunca antes de hoy) y otra después. Sirve
 * cualquiera de `habitaciones`; `ocupaciones` son las de la ventana cercana. Se saltan las que no cumplen su mínimo.
 */
export function otrasFechas(
  pedidas: Noches,
  hoy: Fecha,
  habitaciones: readonly string[],
  ocupaciones: readonly Ocupacion[],
  minimos: readonly NochesConMinimo[],
): readonly Noches[] {
  const porHabitacion = new Map<string, Ocupacion[]>(habitaciones.map((id) => [id, []]));
  for (const o of ocupaciones) porHabitacion.get(o.habitacionId)?.push(o);
  const agendas = [...porHabitacion.values()];
  const hayLibre = ({ entrada, salida }: Noches): boolean =>
    agendas.some((agenda) => agenda.every((o) => o.salida <= entrada || o.entrada >= salida));

  const primera = (sentido: 1 | -1): readonly Noches[] => {
    for (let dias = 1; dias <= DIAS_CERCANOS; dias += 1) {
      const corridas = {
        entrada: sumarDias(pedidas.entrada, sentido * dias),
        salida: sumarDias(pedidas.salida, sentido * dias),
      };
      if (corridas.entrada < hoy || !vendiblesDesde(corridas, hoy).ok) return [];
      if (minimaIncumplida(corridas, hoy, minimos) === null && hayLibre(corridas))
        return [corridas];
    }
    return [];
  };
  return [...primera(-1), ...primera(1)];
}

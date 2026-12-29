import { diasEntre, type Fecha, sumarDias } from '@gesthor/dominio';
import { minimaIncumplida, type NochesConMinimo } from './estancia-minima';
import type { Noches } from './noches';
import type { Reserva } from './reserva';

/** Dónde y cuándo se queda: lo que se cambia al mover una reserva (#85). */
export interface Lugar extends Noches {
  readonly habitacionId: string;
}

export interface NochesQueCambian {
  readonly agregadas: readonly Fecha[];
  readonly quitadas: readonly Fecha[];
}

const nochesDe = ({ entrada, salida }: Noches): readonly Fecha[] =>
  Array.from({ length: diasEntre(entrada, salida) }, (_, i) => sumarDias(entrada, i));

const fueraDe =
  ({ entrada, salida }: Noches) =>
  (noche: Fecha): boolean =>
    noche < entrada || noche >= salida;

/** Las demás se quedan con el precio con que se vendieron. */
export const nochesQueCambian = (antes: Noches, despues: Noches): NochesQueCambian => ({
  agregadas: nochesDe(despues).filter(fueraDe(antes)),
  quitadas: nochesDe(antes).filter(fueraDe(despues)),
});

export const mismoLugar = (a: Lugar, b: Lugar): boolean =>
  a.habitacionId === b.habitacionId && a.entrada === b.entrada && a.salida === b.salida;

type NoSePuede =
  | 'reserva.ya_cancelada'
  | 'reserva.ya_llego'
  | 'reserva.ya_salio'
  | 'reserva.ya_termino'
  | 'reserva.no_se_puede_mover'
  | 'reserva.quitar_noches_cuesta';

/**
 * Qué impide el cambio, o null. Si ya empezó solo se alarga: salir antes (#102) y cambiar de habitación con el huésped
 * adentro (#103) van aparte. Quitar noches cuando cancelar ya cuesta sería una forma de no pagarlo.
 */
export function impideCambiar(
  { cancelacion, llegada, cierre }: Pick<Reserva, 'cancelacion' | 'llegada' | 'cierre'>,
  antes: Lugar,
  despues: Lugar,
  { hoy, cancelarCuesta }: { readonly hoy: Fecha; readonly cancelarCuesta: boolean },
): NoSePuede | null {
  if (cancelacion) return 'reserva.ya_cancelada';
  if (cierre) return 'reserva.ya_salio';
  if (antes.salida < hoy) return 'reserva.ya_termino';
  if (llegada || antes.entrada < hoy) {
    const soloAlarga =
      antes.habitacionId === despues.habitacionId &&
      antes.entrada === despues.entrada &&
      antes.salida <= despues.salida;
    if (soloAlarga) return null;
    return llegada ? 'reserva.ya_llego' : 'reserva.no_se_puede_mover';
  }
  return cancelarCuesta && nochesQueCambian(antes, despues).quitadas.length > 0
    ? 'reserva.quitar_noches_cuesta'
    : null;
}

/** Las noches seguidas van juntas: así no se pide el precio de las que ya se vendieron en medio. */
export function tramosDe(noches: readonly Fecha[]): readonly Noches[] {
  const tramos: Noches[] = [];
  for (const noche of noches) {
    const ultimo = tramos.at(-1);
    const salida = sumarDias(noche, 1);
    if (ultimo?.salida === noche) tramos[tramos.length - 1] = { ...ultimo, salida };
    else tramos.push({ entrada: noche, salida });
  }
  return tramos;
}

/**
 * La estancia mínima que el cambio no cumple, o null. Vuelve a cumplirla quien cambia el día en que llega o se queda
 * menos; alargar nunca la incumple. El día en que llega no se exige para vender una noche que quedaría vacía, pero
 * quien ya la cumplía no la suelta quitando noches.
 */
export function minimaDelCambio(
  antes: Noches,
  despues: Noches,
  hoy: Fecha,
  minimos: readonly NochesConMinimo[],
): number | null {
  const mismaEntrada = antes.entrada === despues.entrada;
  if (mismaEntrada && despues.salida >= antes.salida) return null;
  if (!mismaEntrada || despues.entrada > hoy) return minimaIncumplida(despues, hoy, minimos);
  const minima = minimaIncumplida(despues, sumarDias(hoy, -1), minimos);
  return minima !== null && diasEntre(antes.entrada, antes.salida) >= minima ? minima : null;
}

/** Si esas noches usan por primera vez hoy la habitación: ahí importa que esté en servicio (#81). */
export const empiezaAUsarla = (antes: Lugar, despues: Lugar, noche: Fecha): boolean =>
  !fueraDe(despues)(noche) &&
  (antes.habitacionId !== despues.habitacionId || fueraDe(antes)(noche));

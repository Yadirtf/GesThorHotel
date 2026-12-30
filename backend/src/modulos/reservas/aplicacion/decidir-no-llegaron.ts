import type { Fecha } from '@gesthor/dominio';
import type { EventoDominio } from '../../../compartido/dominio/evento-dominio';
import type { Cancelacion } from '../dominio/cancelacion';
import { decidir, eventoDeCancelacion } from './decidir-cancelacion';
import { momento } from './momento';
import type { MarcaNoLlego } from './puertos/pendientes-del-dia';
import type { ReservaConCondiciones } from './puertos/reservas';

export interface NoLlegada extends Cancelacion {
  readonly reservaId: string;
  readonly evento: EventoDominio;
}

/**
 * Las que hay que marcar, con lo que cobra cada una, o null si alguna no se puede: no es de la sede, entraba después de
 * ese día, ya llegó, se canceló por otra cosa, venció o cuesta otra cosa. La que ya estaba marcada se salta.
 */
export function decidirNoLlegaron(
  leidas: readonly ReservaConCondiciones[],
  marcas: readonly MarcaNoLlego[],
  hasta: Fecha,
  ahora: Date,
): readonly NoLlegada[] | null {
  const porId = new Map(leidas.map((leida) => [leida.reserva.reservaId, leida]));
  const decididas: NoLlegada[] = [];
  for (const { reservaId, penalidadVista, conSenales } of marcas) {
    const leida = porId.get(reservaId);
    if (!leida || leida.reserva.entrada > hasta) return null;
    const { cancelacion } = leida.reserva;
    if (cancelacion?.motivo === 'no-show') continue;
    if (cancelacion) return null;
    const decidida = decidir(leida, 'no-show', penalidadVista, momento(ahora));
    if (!decidida.ok) return null;
    const evento = eventoDeCancelacion(leida, decidida.valor, ahora, { conSenales });
    decididas.push({ ...decidida.valor, reservaId, evento });
  }
  return decididas;
}

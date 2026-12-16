import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { retirablesAntesDe } from '../dominio/invitacion';
import type { RepositorioPurgaInvitaciones } from './puertos/purga-invitaciones';

/**
 * Retira las invitaciones vencidas hace más de RETENCION_VENCIDA_MS (#170). Ya no se renuevan: solo
 * ocupaban el tope de pendientes y un usuario único. Devuelve cuántas retiró para que el bucle siga de
 * inmediato si llenó el lote.
 */
export class PurgarInvitaciones {
  constructor(
    private readonly purga: RepositorioPurgaInvitaciones,
    private readonly reloj: Reloj,
    private readonly lote: number,
  ) {}

  ejecutar(): Promise<number> {
    return this.purga.retirarVencidas(retirablesAntesDe(this.reloj.ahora()), this.lote);
  }
}

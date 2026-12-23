import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { estaVigente } from '../dominio/folio';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

/** Cuánto debe una reserva y por qué (#86). */
export class ConsultarFolio {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  /** `soloVigentes`: una que terminó o se canceló responde igual que si no existiera. */
  async ejecutar(
    solicitante: Solicitante,
    reservaId: string,
    soloVigentes: boolean,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    const leida = await this.folios.leer(contextoDe(solicitante), reservaId);
    const hoy = hoyEnHotel(this.reloj.ahora());
    return leida && (!soloVigentes || estaVigente(leida.cuenta, hoy))
      ? exito(vistaDe(leida, hoy))
      : fallo(errorFolio('folio.reserva_no_encontrada'));
  }
}

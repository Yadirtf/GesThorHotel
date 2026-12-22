import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { RepositorioReservas } from './puertos/reservas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

const POR_PAGINA = 20;

/** Las últimas reservas creadas en la sede activa: para comprobar que lo recién vendido quedó (#80). */
export class ConsultarReservas {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly nombrar: NombrarReservas,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    antesDe: number | null,
  ): Promise<{ readonly reservas: readonly VistaReserva[]; readonly siguiente: number | null }> {
    const contexto = contextoDe(solicitante);
    const leidas = await this.reservas.ultimas(contexto, antesDe, POR_PAGINA + 1);
    const pagina = leidas.slice(0, POR_PAGINA);
    return {
      reservas: await this.nombrar.ejecutar(contexto, pagina),
      siguiente: leidas.length > POR_PAGINA ? (pagina.at(-1)?.numero ?? null) : null,
    };
  }
}

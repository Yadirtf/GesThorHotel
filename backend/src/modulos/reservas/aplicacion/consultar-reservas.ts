import { exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { Reserva } from '../dominio/reserva';
import type { RepositorioReservas } from './puertos/reservas';
import type { ReservasNombradas } from './puertos/reservas-nombradas';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

const POR_PAGINA = 20;

/** Las últimas reservas creadas en la sede activa: para comprobar que lo recién vendido quedó (#80). */
export class ConsultarReservas implements ReservasNombradas {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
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

  /**
   * La que dicta quien llama (#95). `soloEnPie` deja fuera las canceladas y las que ya terminaron: responde igual que
   * si no existieran.
   */
  async porNumero(
    solicitante: Solicitante,
    numero: number,
    soloEnPie: boolean,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    return this.mostrar(contexto, await this.reservas.porNumero(contexto, numero), soloEnPie);
  }

  /** La de una cuenta (#86), con las mismas reglas. */
  async porId(
    solicitante: Solicitante,
    reservaId: string,
    soloEnPie: boolean,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    return this.mostrar(contexto, await this.reservas.porId(contexto, reservaId), soloEnPie);
  }

  async leer(
    contexto: ContextoEmpresa,
    reservaIds: readonly string[],
  ): Promise<readonly VistaReserva[]> {
    if (reservaIds.length === 0) return [];
    const leidas = new Map(
      (await this.reservas.varias(contexto, reservaIds)).map((r) => [r.reservaId, r]),
    );
    return this.nombrar.ejecutar(
      contexto,
      reservaIds.flatMap((id) => leidas.get(id) ?? []),
    );
  }

  private async mostrar(
    contexto: ContextoEmpresa,
    reserva: Reserva | null,
    soloEnPie: boolean,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const enPie =
      reserva?.cancelacion === null && reserva.salida >= fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const [vista] =
      reserva && (enPie || !soloEnPie) ? await this.nombrar.ejecutar(contexto, [reserva]) : [];
    return vista ? exito(vista) : fallo(errorReserva('reserva.no_encontrada'));
  }
}

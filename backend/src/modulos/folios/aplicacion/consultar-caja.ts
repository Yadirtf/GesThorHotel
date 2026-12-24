import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { type ErrorCaja, errorCaja } from '../dominio/errores-caja';
import type {
  FiltroTurnos,
  NombresDelEquipo,
  PosicionTurno,
  RepositorioCaja,
} from './puertos/caja';
import {
  type MiCaja,
  miCajaDe,
  OTRAS,
  personasDe,
  type TurnoVisto,
  turnoVisto,
} from './vista-caja';

const POR_PAGINA = 30;

export interface PaginaTurnos {
  readonly turnos: readonly TurnoVisto[];
  /** null: no hay más. */
  readonly siguiente: PosicionTurno | null;
}

/** La caja de quien pregunta y los cierres que puede ver: los suyos, o los de todos si supervisa (#97). */
export class ConsultarCaja {
  constructor(
    private readonly cajas: RepositorioCaja,
    private readonly equipo: NombresDelEquipo,
  ) {}

  async mia(solicitante: Solicitante): Promise<MiCaja> {
    const contexto = contextoDe(solicitante);
    const { cuentaId } = solicitante;
    const abiertos = await this.cajas.abiertos(contexto, OTRAS + 1);
    // Va en Inicio: los nombres solo se buscan si hay otras que nombrar.
    const hayOtras = abiertos.some((t) => t.abiertoPor !== cuentaId);
    const personas = hayOtras ? await personasDe(this.equipo, contexto) : new Map<string, never>();
    return miCajaDe(abiertos, personas, cuentaId);
  }

  async turnos(
    solicitante: Solicitante,
    { estado, despuesDe }: Pick<FiltroTurnos, 'estado' | 'despuesDe'>,
    supervisa: boolean,
  ): Promise<PaginaTurnos> {
    const { cuentaId } = solicitante;
    const contexto = contextoDe(solicitante);
    const leidos = await this.cajas.listar(contexto, {
      ...{ estado, despuesDe, de: supervisa ? null : cuentaId },
      cuantos: POR_PAGINA + 1,
    });
    if (leidos.length === 0) return { turnos: [], siguiente: null };
    const personas = await personasDe(this.equipo, contexto);
    const pagina = leidos.slice(0, POR_PAGINA);
    const ultimo = leidos.length > POR_PAGINA ? pagina.at(-1)?.turno : undefined;
    return {
      turnos: pagina.map((leido) => turnoVisto(leido, personas, cuentaId)),
      siguiente: ultimo ? { abiertoEn: ultimo.abiertoEn, id: ultimo.id } : null,
    };
  }

  /** La ajena responde igual que una que no existe a quien no supervisa. */
  async turno(
    solicitante: Solicitante,
    turnoId: string,
    supervisa: boolean,
  ): Promise<Resultado<TurnoVisto, ErrorCaja>> {
    const { cuentaId } = solicitante;
    const contexto = contextoDe(solicitante);
    const leido = await this.cajas.uno(contexto, turnoId);
    if (!leido || (!supervisa && leido.turno.abiertoPor !== cuentaId)) {
      return fallo(errorCaja('caja.no_encontrada'));
    }
    return exito(turnoVisto(leido, await personasDe(this.equipo, contexto), cuentaId));
  }
}

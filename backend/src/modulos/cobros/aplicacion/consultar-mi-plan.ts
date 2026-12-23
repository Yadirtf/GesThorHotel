import { type Dinero, type Fecha, fechaEn } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { Orden, SedeDeOrden } from '../dominio/orden';
import { ultimoDia } from '../dominio/vigencia';
import type { LectorMiPlan, PagoSinPlan } from './puertos/mi-plan';
import type { Pasarela } from './puertos/pasarela';

export interface PlanContratado {
  readonly nombre: string;
  readonly estado: 'vigente' | 'vencido';
  readonly desde: Fecha;
  readonly ultimoDia: Fecha;
  readonly total: Dinero;
  /** Con todos sus módulos: los del plan y los que se sumaron. */
  readonly sedes: readonly SedeDeOrden[];
}

export interface MiPlan {
  readonly plan: PlanContratado | null;
  /** La orden que se está pagando, para no perderla si se cierra la página. */
  readonly ordenEnProceso: string | null;
  /** El último, si no dejó ningún plan: para saber qué pasó sin guardar el enlace. */
  readonly ultimoPago: PagoSinPlan | null;
}

/** Qué tiene contratado el hotel y hasta cuándo (#82). */
export class ConsultarMiPlan {
  constructor(
    private readonly lector: LectorMiPlan,
    private readonly pasarela: Pasarela | null,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(contexto: ContextoEmpresa): Promise<MiPlan> {
    const ahora = this.reloj.ahora();
    const { contratada, ordenEnProceso, ultimoPago } = await this.lector.leer(
      contexto,
      this.pasarela?.modo ?? null,
      ahora,
    );
    const hoy = fechaEn(ahora, 'America/Bogota');
    return { plan: contratada && aPlan(contratada, hoy), ordenEnProceso, ultimoPago };
  }
}

function aPlan(orden: Orden, hoy: Fecha): PlanContratado | null {
  const { vigencia, planNombre, total, sedes, modulosDelPlan } = orden;
  if (!vigencia) return null;
  return {
    nombre: planNombre,
    estado: vigencia.hasta > hoy ? 'vigente' : 'vencido',
    desde: vigencia.desde,
    ultimoDia: ultimoDia(vigencia),
    total,
    sedes: sedes.map((s) => ({ ...s, modulos: [...modulosDelPlan, ...s.modulos] })),
  };
}

import { type Dinero, exito, type Fecha, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { nocheDe } from '../../../compartido/dominio/noche-de-hotel';
import type { ErrorInforme } from '../dominio/errores-informe';
import { informeDeOcupacion, type InformeOcupacion } from '../dominio/ocupacion';
import { leerPeriodo, type Periodo } from '../dominio/periodo';
import type { LecturasOcupacion } from './puertos/lecturas-ocupacion';

export interface VistaOcupacion extends InformeOcupacion, Periodo {
  /** null: la sede nunca ha cerrado un día. */
  readonly primerCierre: Fecha | null;
  readonly cobrosPorCancelar: Dinero;
}

/** El informe de ocupación e ingresos de la sede activa (#110). Se calcula al leer: nada queda guardado. */
export class ConsultarOcupacion {
  constructor(
    private readonly lecturas: LecturasOcupacion,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    fechas: { readonly desde: string; readonly hasta: string },
  ): Promise<Resultado<VistaOcupacion, ErrorInforme>> {
    const periodo = leerPeriodo(fechas.desde, fechas.hasta);
    if (!periodo.ok) return periodo;
    const noche = nocheDe(this.reloj.ahora());
    const leido = await this.lecturas.leer(contextoDe(solicitante), periodo.valor);
    const { primerCierre, cobrosPorCancelar } = leido;
    return exito({
      ...periodo.valor,
      ...informeDeOcupacion(periodo.valor, noche, leido),
      ...{ primerCierre, cobrosPorCancelar },
    });
  }
}

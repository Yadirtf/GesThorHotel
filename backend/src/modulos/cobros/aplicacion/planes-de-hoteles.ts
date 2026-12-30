import { type Fecha, fechaEn } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { estadoDelPlan, ultimoDia } from '../dominio/vigencia';
import type { LectorPlanesDeHoteles } from './puertos/planes-de-hoteles';

export interface PlanResumido {
  readonly nombre: string;
  readonly estado: 'vigente' | 'vencido';
  readonly ultimoDia: Fecha;
}

/** Qué plan tiene cada hotel y hasta cuándo, para la consola (#112): lo mismo que el hotel ve en «Mi plan». */
export class PlanesDeHoteles {
  constructor(
    private readonly lector: LectorPlanesDeHoteles,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<ReadonlyMap<string, PlanResumido> | 'sin-permiso'> {
    const planes = await this.lector.leer(sesion, hoteles);
    if (planes === 'sin-permiso') return planes;
    const hoy = fechaEn(this.reloj.ahora(), 'America/Bogota');
    return new Map(
      planes.map(({ hotelId, nombre, hasta }) => [
        hotelId,
        { nombre, estado: estadoDelPlan({ hasta }, hoy), ultimoDia: ultimoDia({ hasta }) },
      ]),
    );
  }
}

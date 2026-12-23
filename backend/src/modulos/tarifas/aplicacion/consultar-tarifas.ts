import { type Fecha, fechaEn } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { porNombre } from '../dominio/plan';
import type { Tarifario } from '../dominio/tarifario';
import type { RepositorioTarifas } from './puertos/tarifario';

/** Los precios de la sede activa, con las temporadas en orden de fecha, los planes por nombre y el día de hoy en el hotel. */
export class ConsultarTarifas {
  constructor(
    private readonly tarifas: RepositorioTarifas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(solicitante: Solicitante): Promise<Tarifario & { readonly hoy: Fecha }> {
    const { base, temporadas, planes } = await this.tarifas.leer(contextoDe(solicitante));
    return {
      hoy: fechaEn(this.reloj.ahora(), ZONA_HOTEL),
      base,
      temporadas: [...temporadas].sort((a, b) => (a.desde < b.desde ? -1 : 1)),
      planes: porNombre(planes),
    };
  }
}

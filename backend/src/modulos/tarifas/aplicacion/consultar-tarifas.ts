import { type Fecha, fechaEn } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { Tarifario } from '../dominio/tarifario';
import type { RepositorioTarifas } from './puertos/tarifario';

/** Todas las sedes están en Colombia (#63). La fecha hotelera, que cambia con el cierre del día, es de #109. */
const ZONA = 'America/Bogota';

/** Los precios de la sede activa, con las temporadas en orden de fecha y el día de hoy en el hotel. */
export class ConsultarTarifas {
  constructor(
    private readonly tarifas: RepositorioTarifas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(solicitante: Solicitante): Promise<Tarifario & { readonly hoy: Fecha }> {
    const { base, temporadas } = await this.tarifas.leer(contextoDe(solicitante));
    return {
      hoy: fechaEn(this.reloj.ahora(), ZONA),
      base,
      temporadas: [...temporadas].sort((a, b) => (a.desde < b.desde ? -1 : 1)),
    };
  }
}

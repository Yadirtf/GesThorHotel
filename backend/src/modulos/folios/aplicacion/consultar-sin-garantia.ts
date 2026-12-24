import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { sinGarantia } from '../dominio/garantia';
import type {
  CompaniasConCredito,
  LectorDeGarantias,
  ReservaNombrada,
  ReservasNombradas,
} from './puertos/garantias';
import { hoyEnHotel } from './vista-folio';

const MAXIMO = 200;

/** A quién hay que pedirle todavía el anticipo (#94). */
export class ConsultarSinGarantia<R extends ReservaNombrada> {
  constructor(
    private readonly garantias: LectorDeGarantias,
    private readonly companias: CompaniasConCredito,
    private readonly reservas: ReservasNombradas<R>,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
  ): Promise<{ readonly reservas: readonly R[]; readonly hayMas: boolean }> {
    const contexto = contextoDe(solicitante);
    const leidas = await this.garantias.leer(contexto, hoyEnHotel(this.reloj.ahora()));
    const companias = new Set(leidas.reservas.flatMap(({ companiaId }) => companiaId ?? []));
    const conCredito = await this.companias.leer(contexto, [...companias]);
    const faltan = sinGarantia(leidas.reservas, leidas.conPago, conCredito);
    const primeras = faltan.slice(0, MAXIMO).map(({ reservaId }) => reservaId);
    return {
      reservas: await this.reservas.leer(contexto, primeras),
      hayMas: faltan.length > MAXIMO,
    };
  }
}

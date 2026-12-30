import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { leerBusqueda } from '../dominio/busqueda';
import type { CompaniaOfrecida, CompaniasBreves } from './puertos/companias-breves';

const MAXIMO = 10;

/** Para que recepción diga por cuál viene un huésped, sin ver el contacto ni el crédito de ninguna. */
export class OfrecerCompanias {
  constructor(private readonly companias: CompaniasBreves) {}

  async ejecutar(
    solicitante: Solicitante,
    texto: string,
  ): Promise<{ readonly companias: readonly CompaniaOfrecida[]; readonly hayMas: boolean }> {
    const halladas = await this.companias.activas(
      contextoDe(solicitante),
      leerBusqueda(texto),
      MAXIMO + 1,
    );
    return { companias: halladas.slice(0, MAXIMO), hayMas: halladas.length > MAXIMO };
  }
}

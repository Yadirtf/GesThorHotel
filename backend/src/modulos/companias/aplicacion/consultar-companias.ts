import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { leerBusqueda } from '../dominio/busqueda';
import type { Compania } from '../dominio/compania';
import { errorCompanias, type ErrorCompanias } from '../dominio/errores-companias';
import type { RepositorioCompanias } from './puertos/companias';

const MAXIMO = 50;

export interface PaginaCompanias {
  readonly companias: readonly Compania[];
  /** Hay más de las que caben: toca afinar la búsqueda. */
  readonly hayMas: boolean;
  /** Si el hotel tiene alguna archivada, para ofrecer verlas. */
  readonly hayArchivadas: boolean;
}

export class ConsultarCompanias {
  constructor(private readonly companias: RepositorioCompanias) {}

  async buscar(
    solicitante: Solicitante,
    { texto, archivadas }: { readonly texto: string; readonly archivadas: boolean },
  ): Promise<PaginaCompanias> {
    const contexto = contextoDe(solicitante);
    const criterio = { ...leerBusqueda(texto), archivadas };
    const { halladas, hayArchivadas } = await this.companias.buscar(contexto, criterio, MAXIMO + 1);
    return {
      companias: halladas.slice(0, MAXIMO),
      hayMas: halladas.length > MAXIMO,
      hayArchivadas,
    };
  }

  async una(
    solicitante: Solicitante,
    companiaId: string,
  ): Promise<Resultado<Compania, ErrorCompanias>> {
    const compania = await this.companias.leer(contextoDe(solicitante), companiaId);
    return compania ? exito(compania) : fallo(errorCompanias('compania.no_encontrada'));
  }
}

import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { CompaniaDelHuesped, LeerCompania } from './puertos/compania-del-huesped';
import type { VistaHuesped } from './vista-huesped';

export interface Ficha extends VistaHuesped {
  readonly compania: CompaniaDelHuesped | null;
}

/** Completa la ficha con el nombre de su empresa, que es de otro módulo. Las búsquedas no la llevan. */
export class FichaHuesped {
  constructor(private readonly leerCompania: LeerCompania) {}

  async completar(solicitante: Solicitante, vista: VistaHuesped): Promise<Ficha> {
    const { companiaId } = vista;
    const compania =
      companiaId === null ? null : await this.leerCompania(contextoDe(solicitante), companiaId);
    return { ...vista, compania };
  }
}

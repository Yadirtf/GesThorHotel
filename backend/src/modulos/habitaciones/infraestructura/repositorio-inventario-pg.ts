import { fallo, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import type { CambiosInventario, RepositorioInventario } from '../aplicacion/puertos/inventario';
import {
  type CodigoErrorInventario,
  type ErrorInventario,
  errorInventario,
} from '../dominio/errores-inventario';
import type { Inventario } from '../dominio/inventario';
import { cambiosEn } from './cambios-inventario-pg';
import { leerInventario } from './leer-inventario-pg';
import { turnoDeInventario } from './turno-de-inventario';

/** Inventario de la sede en PostgreSQL, con gesthor_app y RLS por empresa y sede (ADR-0005). */
export class RepositorioInventarioPg implements RepositorioInventario {
  private readonly escrituras: EscriturasPorSede;

  constructor(private readonly ejecutor: EjecutorEmpresa) {
    this.escrituras = turnoDeInventario(ejecutor);
  }

  leer(contexto: ContextoEmpresa): Promise<Inventario> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, leerInventario);
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosInventario, actual: Inventario) => Promise<Resultado<T, ErrorInventario>>,
  ): Promise<Resultado<T, ErrorInventario>> {
    try {
      return await this.escrituras.ejecutar(contexto, async (tx) =>
        trabajo(cambiosEn(tx), await leerInventario(tx)),
      );
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) {
        return fallo(errorInventario(causa.codigo as CodigoErrorInventario));
      }
      throw causa;
    }
  }
}

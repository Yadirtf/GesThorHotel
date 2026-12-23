import { fallo, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type {
  CambiosHuespedes,
  CriterioBusqueda,
  RepositorioHuespedes,
} from '../aplicacion/puertos/huespedes';
import {
  type CodigoErrorHuespedes,
  type ErrorHuespedes,
  errorHuespedes,
} from '../dominio/errores-huespedes';
import type { Huesped } from '../dominio/huesped';
import type { Responsable } from '../dominio/responsable';
import { cambiosEn } from './cambios-huespedes-pg';
import {
  buscarHuespedes,
  buscarPorNombre,
  leerHuesped,
  leerResponsable,
} from './leer-huespedes-pg';

/** Huéspedes en PostgreSQL, con gesthor_app y RLS por empresa (ADR-0005): los ven todas las sedes. */
export class RepositorioHuespedesPg implements RepositorioHuespedes {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  responsable(contexto: ContextoEmpresa): Promise<Responsable | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, leerResponsable);
  }

  leer(contexto: ContextoEmpresa, huespedId: string): Promise<Huesped | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerHuesped(tx, huespedId),
    );
  }

  buscar(
    contexto: ContextoEmpresa,
    criterio: CriterioBusqueda,
    maximo: number,
  ): Promise<readonly Huesped[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      buscarHuespedes(tx, criterio, maximo),
    );
  }

  buscarPorNombre(
    contexto: ContextoEmpresa,
    palabras: readonly string[],
    maximo: number,
  ): Promise<readonly Huesped[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      buscarPorNombre(tx, palabras, maximo),
    );
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosHuespedes) => Promise<Resultado<T, ErrorHuespedes>>,
  ): Promise<Resultado<T, ErrorHuespedes>> {
    try {
      return await this.ejecutor.ejecutar(contexto, (tx) => trabajo(cambiosEn(tx)));
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) {
        return fallo(errorHuespedes(causa.codigo as CodigoErrorHuespedes));
      }
      throw causa;
    }
  }
}

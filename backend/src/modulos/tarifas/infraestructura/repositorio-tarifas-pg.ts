import { fallo, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import type { CambiosTarifas, RepositorioTarifas } from '../aplicacion/puertos/tarifario';
import {
  type CodigoErrorTarifas,
  type ErrorTarifas,
  errorTarifas,
} from '../dominio/errores-tarifas';
import type { Tarifario, TarifarioPara } from '../dominio/tarifario';
import { cambiosEn } from './cambios-tarifas-pg';
import { leerTarifas } from './leer-tarifas-pg';

/** Tarifas de la sede en PostgreSQL, con gesthor_app y RLS por empresa y sede (ADR-0005). */
export class RepositorioTarifasPg implements RepositorioTarifas {
  private readonly escrituras: EscriturasPorSede;

  constructor(private readonly ejecutor: EjecutorEmpresa) {
    this.escrituras = new EscriturasPorSede(ejecutor, 'tarifas');
  }

  leer(contexto: ContextoEmpresa, companiaId: string | null = null): Promise<TarifarioPara> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerTarifas(tx, companiaId),
    );
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosTarifas, actual: Tarifario) => Promise<Resultado<T, ErrorTarifas>>,
  ): Promise<Resultado<T, ErrorTarifas>> {
    try {
      return await this.escrituras.ejecutar(contexto, async (tx) =>
        trabajo(cambiosEn(tx), await leerTarifas(tx)),
      );
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) {
        return fallo(errorTarifas(causa.codigo as CodigoErrorTarifas));
      }
      throw causa;
    }
  }
}

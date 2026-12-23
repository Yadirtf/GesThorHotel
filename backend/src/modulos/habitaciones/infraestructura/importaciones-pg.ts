import { fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import type {
  CambiosImportacion,
  RepositorioImportaciones,
} from '../aplicacion/puertos/importaciones';
import {
  type CodigoErrorImportacion,
  type ErrorImportacion,
  errorImportacion,
} from '../dominio/errores-importacion';
import type { Importacion } from '../dominio/importacion';
import type { Inventario } from '../dominio/inventario';
import { cambiosDeImportacionEn, leerUna } from './cambios-importacion-pg';
import { leerInventario } from './leer-inventario-pg';
import { turnoDeInventario } from './turno-de-inventario';

/** Cargas de habitaciones en PostgreSQL (#78), con gesthor_app y RLS por empresa y sede. */
export class ImportacionesPg implements RepositorioImportaciones {
  private readonly escrituras: EscriturasPorSede;

  constructor(private readonly ejecutor: EjecutorEmpresa) {
    this.escrituras = turnoDeInventario(ejecutor);
  }

  leer(contexto: ContextoEmpresa, importacionId: string): Promise<Importacion | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerUna(tx, sql`id = ${importacionId}`),
    );
  }

  ultima(contexto: ContextoEmpresa, desde: Date): Promise<Importacion | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerUna(tx, sql`creada_en >= ${desde.toISOString()}::timestamptz`),
    );
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosImportacion, actual: Inventario) => Promise<Resultado<T, ErrorImportacion>>,
  ): Promise<Resultado<T, ErrorImportacion>> {
    try {
      return await this.escrituras.ejecutar(contexto, async (tx) =>
        trabajo(cambiosDeImportacionEn(tx), await leerInventario(tx)),
      );
    } catch (causa) {
      if (!(causa instanceof ChoqueDeBase)) throw causa;
      // Con el inventario bloqueado, un choque suyo no es pasajero: viene de los datos y repetir daría lo mismo.
      const propio = String(causa.codigo).startsWith('importacion.');
      return fallo(
        errorImportacion(
          propio ? (causa.codigo as CodigoErrorImportacion) : 'importacion.inventario_choca',
        ),
      );
    }
  }
}

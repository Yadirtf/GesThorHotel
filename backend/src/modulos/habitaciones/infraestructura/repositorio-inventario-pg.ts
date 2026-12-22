import { fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { CambiosInventario, RepositorioInventario } from '../aplicacion/puertos/inventario';
import { type ErrorInventario, errorInventario } from '../dominio/errores-inventario';
import type { Inventario } from '../dominio/inventario';
import { cambiosEn } from './cambios-inventario-pg';
import { ChoqueInventario } from './choques-inventario';
import { leerInventario } from './leer-inventario-pg';

/** Inventario de la sede en PostgreSQL, con gesthor_app y RLS por empresa y sede (ADR-0005). */
export class RepositorioInventarioPg implements RepositorioInventario {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa): Promise<Inventario> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, leerInventario);
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosInventario, actual: Inventario) => Promise<Resultado<T, ErrorInventario>>,
  ): Promise<Resultado<T, ErrorInventario>> {
    try {
      return await this.ejecutor.ejecutar(contexto, async (tx) => {
        // En su propia sentencia y antes de leer: los cambios de la sede van de uno en uno.
        const llave = `habitaciones:${contexto.empresaId}:${contexto.sedeActivaId}`;
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`);
        return trabajo(cambiosEn(tx), await leerInventario(tx));
      });
    } catch (causa) {
      if (causa instanceof ChoqueInventario) return fallo(errorInventario(causa.codigo));
      throw causa;
    }
  }
}

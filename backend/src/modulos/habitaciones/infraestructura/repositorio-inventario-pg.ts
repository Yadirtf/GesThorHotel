import { fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { SemaforoPorLlave } from '../../../compartido/infraestructura/concurrencia/semaforo-por-llave';
import type { CambiosInventario, RepositorioInventario } from '../aplicacion/puertos/inventario';
import { type ErrorInventario, errorInventario } from '../dominio/errores-inventario';
import type { Inventario } from '../dominio/inventario';
import { cambiosEn } from './cambios-inventario-pg';
import { ChoqueInventario } from './choques-inventario';
import { leerInventario } from './leer-inventario-pg';

/**
 * Una escritura por sede a la vez en esta instancia; las demás esperan aquí, sin conexión. El tope de espera acota
 * también cuánto puede envejecer el permiso que leyó la guarda.
 */
const TURNOS_POR_SEDE = { maximo: 1, enEspera: 20, esperaMs: 3_000 };

/** Inventario de la sede en PostgreSQL, con gesthor_app y RLS por empresa y sede (ADR-0005). */
export class RepositorioInventarioPg implements RepositorioInventario {
  private readonly turnos = new SemaforoPorLlave(TURNOS_POR_SEDE);

  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa): Promise<Inventario> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, leerInventario);
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosInventario, actual: Inventario) => Promise<Resultado<T, ErrorInventario>>,
  ): Promise<Resultado<T, ErrorInventario>> {
    const llave = `habitaciones:${contexto.empresaId}:${contexto.sedeActivaId}`;
    try {
      return await this.turnos.ejecutar(llave, () =>
        this.ejecutor.ejecutar(contexto, async (tx) => {
          // Entre instancias ordena la base. En su propia sentencia y antes de leer: ve lo ya confirmado.
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 0))`);
          return trabajo(cambiosEn(tx), await leerInventario(tx));
        }),
      );
    } catch (causa) {
      if (causa instanceof ChoqueInventario) return fallo(errorInventario(causa.codigo));
      throw causa;
    }
  }
}

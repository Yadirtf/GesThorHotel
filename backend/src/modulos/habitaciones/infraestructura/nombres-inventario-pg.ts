import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { NombresInventario } from '../aplicacion/puertos/nombres-inventario';

/** Con gesthor_app: RLS deja ver las sedes permitidas del contexto. */
export class NombresInventarioPg implements NombresInventario {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa): Promise<ReadonlyMap<string, string>> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ id: string; nombre: string }>(sql`
        SELECT id, nombre FROM tipos_habitacion UNION ALL SELECT id, nombre FROM pisos`);
      return new Map(rows.map((f) => [f.id, f.nombre]));
    });
  }
}

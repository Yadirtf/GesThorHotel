import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { NombresInventario } from '../aplicacion/puertos/nombres-inventario';

/** Con gesthor_app y RLS: se ven los de `sedes`, que son de la empresa del contexto o no muestran nada. */
export class NombresInventarioPg implements NombresInventario {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa, sedes: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const ampliado = { ...contexto, sedesPermitidas: sedes, soloLectura: true };
    return this.ejecutor.ejecutar(ampliado, async (tx) => {
      const { rows } = await tx.execute<{ id: string; nombre: string }>(sql`
        SELECT id, nombre FROM tipos_habitacion UNION ALL SELECT id, nombre FROM pisos`);
      return new Map(rows.map((f) => [f.id, f.nombre]));
    });
  }
}

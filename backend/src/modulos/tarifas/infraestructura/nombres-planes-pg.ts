import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { NombreDePlan, NombresPlanes } from '../aplicacion/puertos/nombres-planes';

export class NombresPlanesPg implements NombresPlanes {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(
    contexto: ContextoEmpresa,
    planIds: readonly string[],
  ): Promise<ReadonlyMap<string, NombreDePlan>> {
    // Casi ninguna lista tiene planes: sin ellos no se va a la base.
    if (planIds.length === 0) return Promise.resolve(new Map());
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ id: string; nombre: string; convenio: boolean }>(sql`
        SELECT id, nombre, convenio FROM planes
         WHERE ${EN_SEDE} AND id = ANY(${sql.param([...planIds])}::uuid[])`);
      return new Map(rows.map((f) => [f.id, { nombre: f.nombre, convenio: f.convenio }]));
    });
  }
}

import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  NOMBRES_HUESPEDES,
  type NombreHuesped,
  type NombresHuespedes,
} from '../aplicacion/puertos/nombres-huespedes';
import { cubreCompania } from '../dominio/textos-autorizacion';

interface Fila extends Omit<NombreHuesped, 'cubreCompania'>, Record<string, unknown> {
  readonly id: string;
  readonly version: string;
}

/** Con gesthor_app y RLS: solo huéspedes de la empresa del contexto. Rige la última autorización. */
export class NombresHuespedesPg implements NombresHuespedes {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  async leer(
    contexto: ContextoEmpresa,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, NombreHuesped>> {
    if (ids.length === 0) return new Map();
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<Fila>(sql`
        SELECT h.id, concat_ws(' ', h.nombres, h.apellidos) AS nombre, a.decision = 'otorgada' AS autoriza,
               a.version_texto AS version
          FROM huespedes h
          CROSS JOIN LATERAL (
            SELECT decision, version_texto FROM autorizaciones_huesped u
             WHERE u.empresa_id = h.empresa_id AND u.huesped_id = h.id
             ORDER BY u.numero DESC LIMIT 1) a
         WHERE h.empresa_id = public.app_empresa_id() AND h.id = ANY(${sql.param(ids)}::uuid[])`);
      return new Map(
        rows.map(({ id, nombre, autoriza, version }) => [
          id,
          { nombre, autoriza, cubreCompania: autoriza && cubreCompania(version) },
        ]),
      );
    });
  }
}

export const PROVEEDOR_NOMBRES: Provider = {
  provide: NOMBRES_HUESPEDES,
  inject: [EJECUTOR_EMPRESA],
  useFactory: (ejecutor: EjecutorEmpresa | null): NombresHuespedes =>
    ejecutor
      ? new NombresHuespedesPg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

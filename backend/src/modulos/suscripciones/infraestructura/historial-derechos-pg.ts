import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { CambioDeModulo, HistorialDerechos } from '../aplicacion/puertos/historial-derechos';

type Fila = Omit<CambioDeModulo, 'venceEn' | 'registradoEn'> & {
  venceEn: string | Date | null;
  registradoEn: string | Date;
};

export class HistorialDerechosPg implements HistorialDerechos {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  async ultimos(contexto: ContextoEmpresa, cuantos: number): Promise<readonly CambioDeModulo[]> {
    const { rows } = await this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      tx.execute<Fila>(sql`
        SELECT sede_id AS "sedeId", modulo, tipo, origen, vence_en AS "venceEn", motivo,
               creado_en AS "registradoEn"
          FROM movimientos_derecho
         WHERE empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes())
         ORDER BY id DESC LIMIT ${cuantos}`),
    );
    return rows.map((f) => ({
      ...f,
      venceEn: f.venceEn === null ? null : new Date(f.venceEn),
      registradoEn: new Date(f.registradoEn),
    }));
  }
}

import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { DatosLegalesEmpresa } from '../aplicacion/puertos/datos-legales-empresa';

/** Lee la empresa de la sesión: RLS solo deja ver esa. */
export class DatosLegalesEmpresaPg implements DatosLegalesEmpresa {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa): Promise<{ razonSocial: string; nit: string }> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ razonSocial: string; nit: string }>(
        sql`SELECT razon_social AS "razonSocial", nit FROM empresas WHERE empresa_id = public.app_empresa_id()`,
      );
      const [empresa] = rows;
      if (!empresa) throw new Error('La empresa de la sesión no existe');
      return empresa;
    });
  }
}

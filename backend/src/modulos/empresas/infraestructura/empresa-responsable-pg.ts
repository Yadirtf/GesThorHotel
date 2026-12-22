import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  EMPRESA_RESPONSABLE,
  type EmpresaResponsable,
} from '../aplicacion/puertos/empresa-responsable';

/** Lee la empresa de la sesión: RLS solo deja ver esa. */
export class EmpresaResponsablePg implements EmpresaResponsable {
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

export const PROVEEDOR_EMPRESA_RESPONSABLE: Provider = {
  provide: EMPRESA_RESPONSABLE,
  inject: [EJECUTOR_EMPRESA],
  useFactory: (ejecutor: EjecutorEmpresa | null): EmpresaResponsable =>
    ejecutor
      ? new EmpresaResponsablePg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

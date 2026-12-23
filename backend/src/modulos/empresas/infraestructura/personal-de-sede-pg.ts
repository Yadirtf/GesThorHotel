import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { type Permiso, rolesCon, type RolSede } from '../../../compartido/dominio/permisos';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { DIRECTORIO_CUENTAS, type DirectorioCuentas } from '../../identidad';
import {
  PERSONAL_DE_SEDE,
  type PersonaDeSede,
  type PersonalDeSede,
} from '../aplicacion/puertos/personal-de-sede';

/** Con gesthor_app y RLS; los nombres los da identidad. */
export class PersonalDeSedePg implements PersonalDeSede {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly cuentas: DirectorioCuentas,
  ) {}

  async conPermiso(contexto: ContextoEmpresa, permiso: Permiso): Promise<readonly PersonaDeSede[]> {
    const roles = rolesCon(permiso);
    if (roles.length === 0) return [];
    const [{ rows }, cuentas] = await Promise.all([
      this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
        tx.execute<{ miembroId: string; cuentaId: string; rol: RolSede }>(sql`
          SELECT m.id AS "miembroId", m.cuenta_id AS "cuentaId", r.rol
            FROM roles_sede r
            JOIN miembros m ON m.empresa_id = r.empresa_id AND m.id = r.miembro_id
           WHERE r.empresa_id = public.app_empresa_id() AND r.sede_id = public.app_sede_id()
             AND r.rol IN ${roles} AND m.estado = 'activo' AND NOT m.es_dueno`),
      ),
      this.cuentas.delEquipo(contexto),
    ]);
    return rows
      .flatMap(({ miembroId, cuentaId, rol }) => {
        const cuenta = cuentas.get(cuentaId);
        return cuenta ? [{ miembroId, rol, nombre: cuenta.nombre }] : [];
      })
      .sort(
        (a, b) => a.nombre.localeCompare(b.nombre, 'es') || (a.miembroId < b.miembroId ? -1 : 1),
      );
  }
}

export const PROVEEDOR_PERSONAL_DE_SEDE: Provider = {
  provide: PERSONAL_DE_SEDE,
  inject: [EJECUTOR_EMPRESA, DIRECTORIO_CUENTAS],
  useFactory: (ejecutor: EjecutorEmpresa | null, cuentas: DirectorioCuentas): PersonalDeSede =>
    ejecutor
      ? new PersonalDeSedePg(ejecutor, cuentas)
      : { conPermiso: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

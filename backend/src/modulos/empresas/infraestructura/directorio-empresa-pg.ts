import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { DIRECTORIO_CUENTAS, type DirectorioCuentas } from '../../identidad';
import {
  DIRECTORIO_EMPRESA,
  type DirectorioEmpresa,
} from '../aplicacion/puertos/directorio-empresa';

type Nombrado = { id: string; nombre: string };
const porId = (filas: readonly Nombrado[]) => new Map(filas.map((f) => [f.id, f.nombre]));

/** Lee con gesthor_app y RLS por empresa; los nombres de las cuentas los da identidad. */
export class DirectorioEmpresaPg implements DirectorioEmpresa {
  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly cuentas: DirectorioCuentas,
  ) {}

  async leer(
    contexto: ContextoEmpresa,
    invitaciones: readonly string[],
  ): ReturnType<DirectorioEmpresa['leer']> {
    const [equipo, cuentas] = await Promise.all([
      this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
        const miembros = await tx.execute<{ id: string; cuenta_id: string }>(
          sql`SELECT id, cuenta_id FROM miembros`,
        );
        const sedes = await tx.execute<Nombrado>(sql`SELECT id, nombre FROM sedes`);
        const invitados =
          invitaciones.length > 0
            ? await tx.execute<Nombrado>(
                sql`SELECT id, nombre FROM invitaciones WHERE id IN ${invitaciones}`,
              )
            : { rows: [] };
        return {
          miembros: miembros.rows,
          sedes: porId(sedes.rows),
          invitaciones: porId(invitados.rows),
        };
      }),
      this.cuentas.delEquipo(contexto),
    ]);
    return {
      sedes: equipo.sedes,
      invitaciones: equipo.invitaciones,
      personas: equipo.miembros.flatMap(({ id, cuenta_id: cuentaId }) => {
        const cuenta = cuentas.get(cuentaId);
        return cuenta ? [{ miembroId: id, cuentaId, nombre: cuenta.nombre }] : [];
      }),
    };
  }
}

export const PROVEEDOR_DIRECTORIO: Provider = {
  provide: DIRECTORIO_EMPRESA,
  inject: [EJECUTOR_EMPRESA, DIRECTORIO_CUENTAS],
  useFactory: (ejecutor: EjecutorEmpresa | null, cuentas: DirectorioCuentas): DirectorioEmpresa =>
    ejecutor
      ? new DirectorioEmpresaPg(ejecutor, cuentas)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

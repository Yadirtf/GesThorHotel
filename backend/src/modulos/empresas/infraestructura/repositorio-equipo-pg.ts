import { sql } from 'drizzle-orm';
import { esRolSede } from '../../../compartido/dominio/permisos';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type {
  CambiosEquipo,
  MiembroDeEmpresa,
  RepositorioEquipo,
} from '../aplicacion/puertos/equipo';
import type { AsignacionRol, EstadoMiembro, MiembroEquipo } from '../dominio/equipo';

type FilaMiembro = {
  id: string;
  cuenta_id: string;
  es_dueno: boolean;
  estado: EstadoMiembro;
  roles: { sedeId: string; rol: string }[];
};

/**
 * Solo cuentan los roles de sedes activas (#63): los de una sede inactiva no dan alcance a nadie ni se ven en el
 * equipo, y se conservan intactos (guardarRoles no los toca) para cuando se reactive.
 */
const MIEMBROS = sql`
  SELECT m.id, m.cuenta_id, m.es_dueno, m.estado,
         coalesce(jsonb_agg(jsonb_build_object('sedeId', r.sede_id, 'rol', r.rol) ORDER BY r.sede_id)
                    FILTER (WHERE r.sede_id IS NOT NULL), '[]') AS roles
    FROM miembros m
    LEFT JOIN (roles_sede r JOIN sedes s
                 ON s.empresa_id = r.empresa_id AND s.id = r.sede_id AND s.estado = 'activa')
      ON r.empresa_id = m.empresa_id AND r.miembro_id = m.id`;

const aMiembro = (f: FilaMiembro): MiembroEquipo => ({
  miembroId: f.id,
  esDueno: f.es_dueno,
  estado: f.estado,
  roles: f.roles.flatMap((r) => (esRolSede(r.rol) ? [{ sedeId: r.sedeId, rol: r.rol }] : [])),
});

/** Equipo en PostgreSQL, con gesthor_app y RLS por empresa (ADR-0005, ADR-0013). */
export class RepositorioEquipoPg implements RepositorioEquipo {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  listar(contexto: ContextoEmpresa): Promise<readonly MiembroDeEmpresa[]> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      const { rows } = await tx.execute<FilaMiembro>(sql`${MIEMBROS} GROUP BY m.empresa_id, m.id`);
      return rows.map((f) => ({ ...aMiembro(f), cuentaId: f.cuenta_id }));
    });
  }

  cambiar<T>(contexto: ContextoEmpresa, trabajo: (c: CambiosEquipo) => Promise<T>): Promise<T> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      // Un cambio del equipo a la vez por empresa: la regla del último dueño no se rompe en paralelo. NO KEY
      // UPDATE, como en las invitaciones: se excluye a sí mismo y a la gestión de invitaciones, pero no choca con
      // el KEY SHARE que toma aceptar_invitacion al insertar un miembro (#170).
      await tx.execute(
        sql`SELECT 1 FROM empresas WHERE empresa_id = ${contexto.empresaId} FOR NO KEY UPDATE`,
      );
      return trabajo(cambiosEn(tx));
    });
  }
}

/** Un miembro con sus roles, dentro de la transacción (lo usan también las invitaciones). */
export async function leerMiembro(
  tx: Transaccion,
  miembroId: string,
): Promise<MiembroEquipo | null> {
  const { rows } = await tx.execute<FilaMiembro>(
    sql`${MIEMBROS} WHERE m.id = ${miembroId} GROUP BY m.empresa_id, m.id`,
  );
  return rows[0] ? aMiembro(rows[0]) : null;
}

function cambiosEn(tx: Transaccion): CambiosEquipo {
  return {
    miembro: (miembroId) => leerMiembro(tx, miembroId),
    async duenosActivos() {
      const { rows } = await tx.execute<{ cantidad: number }>(
        sql`SELECT count(*)::int AS cantidad FROM miembros WHERE es_dueno AND estado = 'activo'`,
      );
      return rows[0]?.cantidad ?? 0;
    },
    async sedes() {
      const { rows } = await tx.execute<{ id: string }>(
        sql`SELECT id FROM sedes WHERE estado = 'activa'`,
      );
      return rows.map((r) => r.id);
    },
    async guardarRoles(miembroId, roles: readonly AsignacionRol[]) {
      await tx.execute(sql`DELETE FROM roles_sede WHERE miembro_id = ${miembroId}
                             AND sede_id IN (SELECT id FROM sedes WHERE estado = 'activa')`);
      if (roles.length === 0) return;
      const filas = roles.map(
        (r) => sql`(public.app_empresa_id(), ${miembroId}, ${r.sedeId}, ${r.rol})`,
      );
      await tx.execute(sql`INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol)
                           VALUES ${sql.join(filas, sql`, `)}`);
    },
    async cambiarEstado(miembroId, estado) {
      await tx.execute(sql`UPDATE miembros SET estado = ${estado} WHERE id = ${miembroId}`);
    },
    async cambiarDueno(miembroId, esDueno) {
      await tx.execute(sql`UPDATE miembros SET es_dueno = ${esDueno} WHERE id = ${miembroId}`);
    },
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}

import { sql } from 'drizzle-orm';
import type { SedeAccesible } from '../../../compartido/dominio/acceso';
import { esRolSede } from '../../../compartido/dominio/permisos';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type {
  AccesosMiembro,
  RepositorioAccesos,
  SesionQuePide,
} from '../aplicacion/puertos/accesos';

type Fila = {
  miembro_id: string;
  es_dueno: boolean;
  sede_id: string;
  nombre: string;
  rol: string | null;
};

/**
 * Una consulta por petición, con gesthor_app y RLS por empresa (ADR-0013): la sede aún no se conoce, por eso
 * usa el ejecutor sin sede (el mismo de la guarda de autenticación). El dueño entra a todas las sedes activas;
 * una sede inactiva (#63) no da acceso a nadie, aunque sus roles se conserven.
 */
export class AccesosPg implements RepositorioAccesos {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async leer(quien: SesionQuePide): Promise<AccesosMiembro | null> {
    if (quien.metodo === 'soporte') return this.deSoporte(quien);
    const filas = await this.ejecutor.ejecutar(quien, async (tx) => {
      const { rows } = await tx.execute<Fila>(sql`
        SELECT m.id AS miembro_id, m.es_dueno, s.id AS sede_id, s.nombre, r.rol
          FROM miembros m
          JOIN sedes s ON s.empresa_id = m.empresa_id AND s.estado = 'activa'
          LEFT JOIN roles_sede r
            ON r.empresa_id = m.empresa_id AND r.miembro_id = m.id AND r.sede_id = s.id
         WHERE m.cuenta_id = ${quien.cuentaId} AND m.estado = 'activo'
           AND (m.es_dueno OR r.rol IS NOT NULL)
         ORDER BY s.creada_en, s.id`);
      return rows;
    });
    const primera = filas[0];
    if (!primera) return null;
    const sedes: SedeAccesible[] = [];
    for (const fila of filas) {
      const rol = fila.es_dueno ? 'dueno' : fila.rol;
      if (rol === 'dueno' || esRolSede(rol)) {
        sedes.push({ sedeId: fila.sede_id, nombre: fila.nombre, rol });
      }
    }
    return { miembroId: primera.miembro_id, esDueno: primera.es_dueno, sedes };
  }

  /** La guarda de autenticación ya comprobó el acceso; aquí solo se leen las sedes del hotel que mira. */
  private async deSoporte(quien: SesionQuePide): Promise<AccesosMiembro> {
    const sedes = await this.ejecutor.ejecutar(quien, async (tx) => {
      const { rows } = await tx.execute<{ id: string; nombre: string }>(
        sql`SELECT id, nombre FROM sedes WHERE estado = 'activa' ORDER BY creada_en, id`,
      );
      return rows.map(({ id, nombre }) => ({ sedeId: id, nombre, rol: 'soporte' as const }));
    });
    return { miembroId: quien.sesionId, esDueno: false, sedes };
  }
}

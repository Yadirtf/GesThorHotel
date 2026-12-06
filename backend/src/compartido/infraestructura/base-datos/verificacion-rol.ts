import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { CONEXION_BASE_DATOS, type ConexionBaseDatos } from './conexion-base-datos';

export interface EstadoRol {
  readonly saltaRls: boolean;
  readonly hayTablasConRls: boolean;
}

/** El rol saltaría RLS si es superusuario, tiene BYPASSRLS o hereda neon_superuser (roles de la consola de Neon). */
const CONSULTA = `
  SELECT (r.rolsuper OR r.rolbypassrls OR EXISTS (
            SELECT 1 FROM pg_roles g
             WHERE g.rolname = 'neon_superuser' AND pg_has_role(current_user, g.oid, 'MEMBER'))
         ) AS "saltaRls",
         EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relrowsecurity) AS "hayTablasConRls"
    FROM pg_roles r WHERE r.rolname = current_user`;

export async function consultarEstadoRol(conexion: ConexionBaseDatos): Promise<EstadoRol> {
  const { rows } = await conexion.pool.query<EstadoRol>(CONSULTA);
  return rows[0] ?? { saltaRls: true, hayTablasConRls: true };
}

/**
 * Impide que la API atienda datos de negocio con un rol que se salta RLS (ADR-0005). Mientras no haya
 * tablas de negocio solo avisa; en producción, con tablas protegidas, la API no arranca.
 */
@Injectable()
export class VerificacionRol implements OnApplicationBootstrap {
  private readonly registro = new Logger('BaseDatos');

  constructor(
    @Inject(CONEXION_BASE_DATOS) private readonly conexion: ConexionBaseDatos | null,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.conexion) return;
    let estado: EstadoRol;
    try {
      estado = await consultarEstadoRol(this.conexion);
    } catch {
      this.registro.warn('No se pudo verificar el rol de la base de datos');
      return;
    }
    if (!estado.saltaRls) return;
    const mensaje =
      'DATABASE_URL usa un rol que se salta RLS; usa gesthor_app (Docs/forma-de-trabajo/configuracion-despliegue.md, sección 5)';
    if (estado.hayTablasConRls && this.configuracion.entorno === 'production') {
      throw new Error(mensaje);
    }
    this.registro.warn(mensaje);
  }
}

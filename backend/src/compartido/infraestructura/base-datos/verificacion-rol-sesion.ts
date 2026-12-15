import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { CONEXION_SESION, type ConexionBaseDatos } from './conexion-base-datos';

/** Quién es la conexión de sesión (rol activo y usuario con que entró: un SET ROLE no basta) y si podría saltarse RLS (superusuario, BYPASSRLS o neon_superuser). */
const CONSULTA = `
  SELECT current_user AS "rol", session_user AS "usuario",
         (r.rolsuper OR r.rolbypassrls OR EXISTS (
            SELECT 1 FROM pg_roles g
             WHERE g.rolname = 'neon_superuser' AND pg_has_role(current_user, g.oid, 'MEMBER'))
         ) AS "saltaRls"
    FROM pg_roles r WHERE r.rolname = current_user`;

const ROL_ESPERADO = 'gesthor_sesion';

/**
 * DATABASE_URL_SESION abre, rota y cierra sesiones de cualquier cuenta (ADR-0012): en producción tiene que ser
 * exactamente el rol gesthor_sesion, sin privilegios de más. Con otro rol la API no arranca; fuera de
 * producción solo avisa, porque ahí la conexión de sesión puede ser la de desarrollo.
 */
@Injectable()
export class VerificacionRolSesion implements OnApplicationBootstrap {
  private readonly registro = new Logger('BaseDatos');

  constructor(
    @Inject(CONEXION_SESION) private readonly conexion: ConexionBaseDatos | null,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.conexion) return;
    let fila: { rol: string; usuario: string; saltaRls: boolean } | undefined;
    try {
      ({
        rows: [fila],
      } = await this.conexion.pool.query<{ rol: string; usuario: string; saltaRls: boolean }>(
        CONSULTA,
      ));
    } catch {
      // En producción, sin verificar no se arranca: un fallo pasajero no debe dejar pasar un rol de más.
      const aviso = 'No se pudo verificar el rol de la conexión de sesión';
      if (this.configuracion.entorno === 'production') throw new Error(aviso);
      this.registro.warn(aviso);
      return;
    }
    if (fila && fila.rol === ROL_ESPERADO && fila.usuario === ROL_ESPERADO && !fila.saltaRls)
      return;
    const mensaje = `DATABASE_URL_SESION debe usar el rol ${ROL_ESPERADO} sin privilegios de más (Docs/forma-de-trabajo/configuracion-despliegue.md, sección 5d)`;
    if (this.configuracion.entorno === 'production') throw new Error(mensaje);
    this.registro.warn(mensaje);
  }
}

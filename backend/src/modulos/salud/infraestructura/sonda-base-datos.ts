import type { ConexionBaseDatos } from '../../../compartido/infraestructura/base-datos/conexion-base-datos';
import type { SondaDependencia } from '../aplicacion/puertos/sonda-dependencia';
import type { SaludDependencia } from '../dominio/estado-salud';

const NOMBRE = 'base-datos';

/** Sonda de PostgreSQL (Neon): ejecuta SELECT 1. Nunca expone el mensaje de error del driver. */
export class SondaBaseDatos implements SondaDependencia {
  constructor(private readonly conexion: ConexionBaseDatos | null) {}

  async revisar(): Promise<SaludDependencia> {
    if (!this.conexion) return { nombre: NOMBRE, estado: 'no-configurado' };
    try {
      await this.conexion.pool.query('SELECT 1');
      return { nombre: NOMBRE, estado: 'ok' };
    } catch {
      return { nombre: NOMBRE, estado: 'caido' };
    }
  }
}

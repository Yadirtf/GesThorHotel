import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { Credencial, RepositorioCredenciales } from '../aplicacion/puertos/credenciales';

/** Lee la credencial con plataforma.leer_credencial: gesthor_app no ve la tabla de cuentas (ADR-0012). */
export class CredencialesPg implements RepositorioCredenciales {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async leer(correo: string): Promise<Credencial | null> {
    const filas = await this.ejecutor.ejecutar({ cuentaId: null, empresaId: null }, async (tx) => {
      const { rows } = await tx.execute<{
        cuenta: string;
        hash: string;
        estado: Credencial['estado'];
      }>(sql`SELECT cuenta, hash, estado FROM plataforma.leer_credencial(${correo})`);
      return rows;
    });
    const fila = filas[0];
    return fila ? { cuentaId: fila.cuenta, hash: fila.hash, estado: fila.estado } : null;
  }
}

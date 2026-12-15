import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { Perfil, RepositorioPerfil } from '../aplicacion/puertos/perfil';
import type { ReclamosAcceso } from '../dominio/acceso';

export class PerfilPg implements RepositorioPerfil {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async leer(reclamos: ReclamosAcceso): Promise<Perfil | null> {
    const fila = await this.ejecutor.ejecutar(
      { cuentaId: reclamos.cuentaId, empresaId: reclamos.empresaId },
      async (tx) => {
        const { rows } = await tx.execute<{ nombre: string; correo: string }>(
          sql`SELECT nombre, correo FROM plataforma.mi_cuenta()`,
        );
        return rows[0];
      },
    );
    return fila
      ? { nombre: fila.nombre, correo: fila.correo, empresaId: reclamos.empresaId }
      : null;
  }
}

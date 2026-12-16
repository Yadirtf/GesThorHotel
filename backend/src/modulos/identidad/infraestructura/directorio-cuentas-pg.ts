import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { DatosDeCuenta, DirectorioCuentas } from '../aplicacion/puertos/directorio';

type FilaCuenta = { cuenta_id: string; nombre: string; correo: string };

/**
 * Lee el directorio con la función definer plataforma.equipo_de_empresa() (migración 0008), que solo devuelve
 * las cuentas con pertenencia a app.empresa_id. Corre como gesthor_app dentro del contexto de la empresa.
 */
export class DirectorioCuentasPg implements DirectorioCuentas {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  delEquipo(contexto: ContextoEmpresa): Promise<ReadonlyMap<string, DatosDeCuenta>> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      const { rows } = await tx.execute<FilaCuenta>(
        sql`SELECT cuenta_id, nombre, correo FROM plataforma.equipo_de_empresa()`,
      );
      return new Map(rows.map((f) => [f.cuenta_id, { nombre: f.nombre, correo: f.correo }]));
    });
  }
}

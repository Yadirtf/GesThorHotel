import { sql } from 'drizzle-orm';
import type {
  SesionDeOperador,
  VerificadorOperador,
} from '../../../compartido/aplicacion/puertos/verificador-operador';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';

export class OperadoresPg implements VerificadorOperador {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  esOperador({ cuentaId, empresaId, sesionId }: SesionDeOperador): Promise<boolean> {
    return this.ejecutor.ejecutar({ cuentaId, empresaId }, async (tx) => {
      const { rows } = await tx.execute<{ es: boolean }>(
        sql`SELECT plataforma.operador_vigente(${sesionId}::uuid) AS es`,
      );
      return rows[0]?.es === true;
    });
  }
}

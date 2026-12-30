import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../dominio/contexto-empresa';
import {
  anotarEmpresa,
  dispositivoActual,
  soporteActual,
} from '../observabilidad/contexto-peticion';
import type { ConexionBaseDatos } from './conexion-base-datos';
import type { Transaccion } from './transaccion';

/**
 * Única puerta a los datos de negocio (ADR-0005). Abre una transacción, fija el contexto con
 * set_config(..., true) para que valga solo dentro de ella (seguro con el pooler de Neon) y ejecuta el trabajo.
 * Con soloLectura, o si la petición es de soporte aunque nadie lo pida (ADR-0044), la base misma impide escribir y todas las consultas de la transacción ven la misma foto.
 */
export async function ejecutarEnEmpresa<T>(
  conexion: ConexionBaseDatos,
  contexto: ContextoEmpresa,
  trabajo: (tx: Transaccion) => Promise<T>,
): Promise<T> {
  anotarEmpresa(contexto.empresaId, contexto.sedeActivaId);
  const soporte = soporteActual();
  return conexion.db.transaction(
    async (tx) => {
      await tx.execute(sql`
        SELECT set_config('app.empresa_id', ${contexto.empresaId}, true),
               set_config('app.sede_id', ${contexto.sedeActivaId}, true),
               set_config('app.sedes', ${contexto.sedesPermitidas.join(',')}, true),
               set_config('app.usuario_id', ${contexto.usuarioId}, true),
               set_config('app.dispositivo', ${dispositivoActual()}, true),
               set_config('app.soporte', ${soporte}, true)`);
      return trabajo(tx);
    },
    contexto.soloLectura || soporte !== ''
      ? { accessMode: 'read only', isolationLevel: 'repeatable read' }
      : undefined,
  );
}

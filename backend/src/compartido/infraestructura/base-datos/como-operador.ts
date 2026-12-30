import type { SQL } from 'drizzle-orm';
import type { SesionDeOperador } from '../../aplicacion/puertos/verificador-operador';
import type { EjecutorIdentidad } from './ejecutor-identidad';
import { esRechazoDe } from './rechazo';

/**
 * Lee con una función de la base que solo responde a un operador: `funcion` es la que puede negarle el paso.
 * La consulta empieza en otra línea: si falla, el registro solo guarda la primera y no nombra columnas.
 */
export async function comoOperador<F extends Record<string, unknown>>(
  ejecutor: EjecutorIdentidad,
  { cuentaId, empresaId }: SesionDeOperador,
  funcion: string,
  consulta: SQL,
): Promise<readonly F[] | 'sin-permiso'> {
  try {
    const { rows } = await ejecutor.ejecutar({ cuentaId, empresaId }, (tx) =>
      tx.execute<F>(consulta),
    );
    return rows as readonly F[];
  } catch (causa) {
    if (esRechazoDe(funcion, causa)) return 'sin-permiso';
    throw causa;
  }
}

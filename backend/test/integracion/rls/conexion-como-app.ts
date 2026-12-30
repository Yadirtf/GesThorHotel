import type { ConexionBaseDatos } from '../../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { crearConexion } from '../../../src/compartido/infraestructura/base-datos/crear-conexion';
import {
  crearContextoEmpresa,
  type ContextoEmpresa,
} from '../../../src/compartido/dominio/contexto-empresa';
import { urlBasePrueba } from '../url-base-prueba';

/**
 * Conexión que actúa como gesthor_app. Las pruebas entran como superusuario y bajan de rol al conectar,
 * así la base aplica RLS exactamente como en producción.
 */
export function conectarComoApp(rol = 'gesthor_app'): ConexionBaseDatos {
  // El rol se fija al abrir la conexión: si no se puede, la conexión falla en vez de seguir como superusuario.
  const url = new URL(urlBasePrueba());
  url.searchParams.set('options', `-c role=${rol}`);
  return crearConexion(url.toString(), { maximoConexiones: 2 });
}

/** La cuenta de quien actúa en los contextos de prueba. */
export const QUIEN_ACTUA = '99999999-9999-4999-8999-999999999999';

export function contexto(
  empresaId: string,
  sedeActivaId: string,
  sedesPermitidas: readonly string[] = [sedeActivaId],
  soloLectura = false,
): ContextoEmpresa {
  const resultado = crearContextoEmpresa({
    empresaId,
    sedeActivaId,
    sedesPermitidas,
    usuarioId: QUIEN_ACTUA,
    soloLectura,
  });
  if (!resultado.ok) throw new Error(resultado.error.mensaje);
  return resultado.valor;
}

export const IDS = {
  empresaA: 'aaaaaaaa-0000-4000-8000-000000000001',
  empresaB: 'bbbbbbbb-0000-4000-8000-000000000002',
  sedeA1: 'aaaaaaaa-0000-4000-8000-0000000000a1',
  sedeA2: 'aaaaaaaa-0000-4000-8000-0000000000a2',
  sedeB1: 'bbbbbbbb-0000-4000-8000-0000000000b1',
} as const;

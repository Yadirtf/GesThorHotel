import { type ContextoEmpresa, crearContextoEmpresa } from '../../dominio/contexto-empresa';
import type { SesionDeOperador } from '../puertos/verificador-operador';

/**
 * Contexto de quien administra la plataforma sobre un solo hotel (#74, ADR-0011). El hotel sale de la base, por su NIT
 * y para esa sesión; nunca del cuerpo de la petición. Actúa con su propia cuenta, que es la que queda en la bitácora.
 */
export function contextoDeOperador(
  { cuentaId }: SesionDeOperador,
  empresaId: string,
  sedes: { readonly activa: string; readonly permitidas: readonly string[] },
  soloLectura: boolean,
): ContextoEmpresa {
  const contexto = crearContextoEmpresa({
    empresaId,
    sedeActivaId: sedes.activa,
    sedesPermitidas: sedes.permitidas,
    usuarioId: cuentaId,
    soloLectura,
  });
  if (!contexto.ok) throw new Error(contexto.error.mensaje);
  return contexto.valor;
}

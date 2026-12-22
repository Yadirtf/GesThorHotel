import { type AccesoDePeticion, idsDeSedes } from '../../dominio/acceso';
import { type ContextoEmpresa, crearContextoEmpresa } from '../../dominio/contexto-empresa';

/** Quién actúa, tal como lo resolvieron las guardas (sesión y acceso). */
export interface Solicitante {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly acceso: AccesoDePeticion;
}

/**
 * Contexto de la transacción de una petición: la sede activa y todas las sedes a las que entra (ADR-0005). La
 * solo lectura sale del acceso que dejaron las guardas: con el módulo apagado, la base rechaza escribir (ADR-0011).
 */
export function contextoDe({ cuentaId, empresaId, acceso }: Solicitante): ContextoEmpresa {
  const contexto = crearContextoEmpresa({
    empresaId,
    sedeActivaId: acceso.sedeActivaId,
    sedesPermitidas: idsDeSedes(acceso),
    usuarioId: cuentaId,
    soloLectura: acceso.soloLectura,
  });
  // La guarda ya validó estos ids: si no cuadran es un error de programación, no del usuario.
  if (!contexto.ok) throw new Error(contexto.error.mensaje);
  return contexto.valor;
}

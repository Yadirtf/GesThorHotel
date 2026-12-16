import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { idsDeSedes } from '../../../compartido/dominio/acceso';
import {
  type ContextoEmpresa,
  crearContextoEmpresa,
} from '../../../compartido/dominio/contexto-empresa';
import type { ActorEquipo } from '../dominio/equipo';

/** Quién actúa, tal como lo resolvieron las guardas (sesión y acceso). */
export interface Solicitante {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly acceso: AccesoDePeticion;
}

export const actorDe = ({ acceso }: Solicitante): ActorEquipo => ({
  miembroId: acceso.miembroId,
  esDueno: acceso.esDueno,
  sedesQueAdministra: acceso.sedes.filter((s) => s.rol === 'administrador').map((s) => s.sedeId),
});

/** Contexto de la transacción: la sede activa y todas las sedes a las que entra (ADR-0005). */
export function contextoDe({ cuentaId, empresaId, acceso }: Solicitante): ContextoEmpresa {
  const contexto = crearContextoEmpresa({
    empresaId,
    sedeActivaId: acceso.sedeActivaId,
    sedesPermitidas: idsDeSedes(acceso),
    usuarioId: cuentaId,
  });
  // La guarda ya validó estos ids: si no cuadran es un error de programación, no del usuario.
  if (!contexto.ok) throw new Error(contexto.error.mensaje);
  return contexto.valor;
}

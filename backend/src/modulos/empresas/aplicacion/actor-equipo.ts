import type { Solicitante } from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { ActorEquipo } from '../dominio/equipo';

export const actorDe = ({ acceso }: Solicitante): ActorEquipo => ({
  miembroId: acceso.miembroId,
  esDueno: acceso.esDueno,
  sedesQueAdministra: acceso.sedes.filter((s) => s.rol === 'administrador').map((s) => s.sedeId),
});

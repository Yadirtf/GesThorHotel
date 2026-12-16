import { type FichaMiembro, type RepositorioEquipo } from './puertos/equipo';
import { actorDe, contextoDe, type Solicitante } from './actor-equipo';

/**
 * El equipo que ve quien pide (#61). El dueño ve a todos. Un administrador ve a los dueños (para saber a quién
 * acudir) y a quienes tienen rol en sus sedes, solo con los roles de esas sedes.
 */
export class ConsultarEquipo {
  constructor(private readonly equipo: RepositorioEquipo) {}

  async ejecutar(solicitante: Solicitante): Promise<readonly FichaMiembro[]> {
    const todos = await this.equipo.listar(contextoDe(solicitante));
    const actor = actorDe(solicitante);
    if (actor.esDueno) return todos;
    const propias = (sedeId: string) => actor.sedesQueAdministra.includes(sedeId);
    return todos
      .filter((m) => m.esDueno || m.roles.some((r) => propias(r.sedeId)))
      .map((m) => ({ ...m, roles: m.roles.filter((r) => propias(r.sedeId)) }));
  }
}

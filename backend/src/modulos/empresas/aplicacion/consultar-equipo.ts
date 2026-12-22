import { vistaDelEquipo } from '../dominio/politica-equipo';
import type { DirectorioDelEquipo, FichaMiembro, RepositorioEquipo } from './puertos/equipo';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { actorDe } from './actor-equipo';

const orden = (a: FichaMiembro, b: FichaMiembro): number =>
  Number(b.esDueno) - Number(a.esDueno) ||
  a.estado.localeCompare(b.estado) ||
  a.nombre.localeCompare(b.nombre, 'es');

/** El equipo que ve quien pide (#61): miembros con su nombre, recortados por la política del dominio. */
export class ConsultarEquipo {
  constructor(
    private readonly equipo: RepositorioEquipo,
    private readonly directorio: DirectorioDelEquipo,
  ) {}

  async ejecutar(solicitante: Solicitante): Promise<readonly FichaMiembro[]> {
    const contexto = contextoDe(solicitante);
    const [miembros, cuentas] = await Promise.all([
      this.equipo.listar(contexto),
      this.directorio.delEquipo(contexto),
    ]);
    const fichas = miembros.flatMap(({ cuentaId, ...miembro }) => {
      const datos = cuentas.get(cuentaId);
      return datos ? [{ ...miembro, nombre: datos.nombre, correo: datos.correo }] : [];
    });
    return vistaDelEquipo(actorDe(solicitante), fichas.sort(orden));
  }
}

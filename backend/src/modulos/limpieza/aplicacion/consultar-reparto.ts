import { type Fecha, fechaEn } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { responsable } from '../dominio/reparto';
import type { PersonaAsignable, PersonalDeLimpieza } from './puertos/personal';
import type { RepositorioReparto, TableroDeLimpieza } from './puertos/reparto';
import { type Tarea, tareasDe } from './tareas';

export interface RepartoDelDia {
  readonly fecha: Fecha;
  readonly pisos: TableroDeLimpieza['pisos'];
  readonly personas: readonly PersonaAsignable[];
  readonly habitaciones: readonly (Tarea & { readonly asignadaA: string | null })[];
}

/** Todo lo que hace falta para repartir el día (#89): nunca quién se hospeda. */
export class ConsultarReparto {
  constructor(
    private readonly reparto: RepositorioReparto,
    private readonly personal: PersonalDeLimpieza,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(solicitante: Solicitante): Promise<RepartoDelDia> {
    const contexto = contextoDe(solicitante);
    const fecha = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const [personas, tablero] = await Promise.all([
      this.personal.asignables(contexto),
      this.reparto.leer(contexto, fecha),
    ]);
    const asignables = new Set(personas.map((p) => p.miembroId));
    return {
      fecha,
      pisos: tablero.pisos,
      personas,
      habitaciones: tareasDe(tablero).map((tarea) => ({
        ...tarea,
        asignadaA: responsable(tablero.asignaciones.get(tarea.habitacionId), asignables),
      })),
    };
  }
}

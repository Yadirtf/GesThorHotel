import { type Fecha, fechaEn } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import type { RepositorioReparto, TableroDeLimpieza } from './puertos/reparto';
import { type Tarea, tareasDe } from './tareas';

/** Con el cambio que la dejó así, para poder marcarla sin señal (ADR-0038). */
export interface TareaPropia extends Tarea {
  readonly cambioId: string | null;
}

export interface MisTareas {
  readonly fecha: Fecha;
  readonly pisos: TableroDeLimpieza['pisos'];
  readonly tareas: readonly TareaPropia[];
}

/** Solo lo que tiene hoy quien pregunta (#89): ni las demás habitaciones ni sus pisos. */
export class ConsultarMisTareas {
  constructor(
    private readonly reparto: RepositorioReparto,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(solicitante: Solicitante): Promise<MisTareas> {
    const fecha = fechaEn(this.reloj.ahora(), ZONA_HOTEL);
    const tablero = await this.reparto.leer(contextoDe(solicitante), fecha);
    const { miembroId } = solicitante.acceso;
    const tareas = tareasDe(tablero).filter(
      (t) => tablero.asignaciones.get(t.habitacionId) === miembroId,
    );
    const mios = new Set(tareas.map((t) => t.pisoId));
    const cambios = new Map(tablero.habitaciones.map((h) => [h.habitacionId, h.cambioId]));
    return {
      fecha,
      pisos: tablero.pisos.filter((p) => mios.has(p.pisoId)),
      tareas: tareas.map((t) => ({ ...t, cambioId: cambios.get(t.habitacionId) ?? null })),
    };
  }
}

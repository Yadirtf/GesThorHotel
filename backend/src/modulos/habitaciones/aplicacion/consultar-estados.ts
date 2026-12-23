import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { ESTADO_INICIAL, type EstadoDelDia } from '../dominio/estado-del-dia';
import type { Habitacion, Piso } from '../dominio/inventario';
import { ordenNatural } from '../dominio/numero-habitacion';
import type { RepositorioEstados } from './puertos/estados-del-dia';

export interface HabitacionDelTablero extends Pick<
  Habitacion,
  'habitacionId' | 'numero' | 'pisoId'
> {
  readonly estado: EstadoDelDia;
}
export interface TableroEstados {
  readonly pisos: readonly Piso[];
  readonly habitaciones: readonly HabitacionDelTablero[];
}

/** Las habitaciones activas de la sede con su estado del día (#81). El orden fijo deja igual la respuesta si nada cambió. */
export class ConsultarEstados {
  constructor(private readonly estados: RepositorioEstados) {}

  async ejecutar(solicitante: Solicitante): Promise<TableroEstados> {
    const { pisos, habitaciones, estados } = await this.estados.leer(contextoDe(solicitante));
    const porId = new Map(estados.map((e) => [e.habitacionId, e.estado]));
    return {
      pisos: [...pisos].sort((a, b) => ordenNatural(a.nombre, b.nombre)),
      habitaciones: habitaciones
        .map((h) => ({ ...h, estado: porId.get(h.habitacionId) ?? ESTADO_INICIAL }))
        .sort((a, b) => ordenNatural(a.numero, b.numero)),
    };
  }
}

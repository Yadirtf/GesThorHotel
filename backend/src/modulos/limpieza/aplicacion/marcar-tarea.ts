import { exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type ErrorLimpieza, errorLimpieza } from '../dominio/errores-limpieza';
import type { RepositorioReparto } from './puertos/reparto';

/** Quien limpia solo dice si terminó. Inspeccionar o sacar de servicio lo decide otra persona. */
export const ESTADOS_DE_TAREA = ['sucia', 'limpia'] as const;
export type EstadoDeTarea = (typeof ESTADOS_DE_TAREA)[number];

export interface CambioDeTarea {
  readonly estado: EstadoDeTarea;
  readonly estadoVisto: EstadoDeTarea;
}

/** Marcar una habitación propia de hoy (#89). Si ya no es suya, para esa persona no existe. */
export class MarcarTarea {
  constructor(
    private readonly reparto: RepositorioReparto,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    habitacionId: string,
    { estado, estadoVisto }: CambioDeTarea,
  ): Promise<Resultado<void, ErrorLimpieza>> {
    const ahora = this.reloj.ahora();
    const contexto = contextoDe(solicitante);
    const hoy = fechaEn(ahora, ZONA_HOTEL);
    return this.reparto.cambiarTarea(contexto, hoy, habitacionId, async (c, tarea) => {
      if (tarea?.miembroId !== solicitante.acceso.miembroId) {
        return fallo(errorLimpieza('limpieza.tarea_no_encontrada'));
      }
      const { numero, estado: anterior } = tarea;
      if (anterior === estado) return exito(undefined);
      if (anterior !== estadoVisto) return fallo(errorLimpieza('limpieza.estado_cambio'));
      await c.marcar([habitacionId], estado);
      await c.registrar([
        {
          tipo: 'habitaciones.estado-cambiado',
          ocurridoEn: ahora,
          carga: { habitacionId, numero, anterior, nuevo: estado },
        },
      ]);
      return exito(undefined);
    });
  }
}

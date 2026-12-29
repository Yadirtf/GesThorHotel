import { exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { decidirMarca, esDeOtroDia, type Marca, yaSeAplico } from '../dominio/decidir-marca';
import { type ErrorLimpieza, errorLimpieza } from '../dominio/errores-limpieza';
import type { RepositorioReparto } from './puertos/reparto';

/** Marcar una habitación propia de hoy (#89). Si ya no es suya, para esa persona no existe. */
export class MarcarTarea {
  constructor(
    private readonly reparto: RepositorioReparto,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    habitacionId: string,
    marca: Marca,
  ): Promise<Resultado<void, ErrorLimpieza>> {
    const ahora = this.reloj.ahora();
    const contexto = contextoDe(solicitante);
    const hoy = fechaEn(ahora, ZONA_HOTEL);
    return this.reparto.cambiarTarea(contexto, hoy, habitacionId, async (c, tarea) => {
      if (tarea && yaSeAplico(tarea, marca)) return exito(undefined);
      if (esDeOtroDia(marca, hoy)) return fallo(errorLimpieza('limpieza.tarea_de_otro_dia'));
      if (tarea?.miembroId !== solicitante.acceso.miembroId) {
        return fallo(errorLimpieza('limpieza.tarea_no_encontrada'));
      }
      const decision = decidirMarca(tarea, marca);
      if (!decision.ok) return decision;
      if (decision.valor === 'ya-esta') return exito(undefined);
      const { numero, estado: anterior } = tarea;
      const { estado } = marca;
      await c.marcar(
        [habitacionId],
        estado,
        'operacionId' in marca ? marca.operacionId : undefined,
      );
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

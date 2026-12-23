import { exito } from '@gesthor/dominio';

import type { CambioEstado, Respuesta } from '../dominio/estado-limpieza';
import type { Reparto, RespuestaReparto } from '../dominio/reparto';
import { cambiosDe, type Plan } from '../dominio/sugerencia';
import type { ServicioLimpieza } from './puertos/servicio-limpieza';
import type { ServicioReparto } from './puertos/servicio-reparto';

export interface CasosLimpieza extends Pick<ServicioLimpieza, 'consultar' | 'misTareas'> {
  readonly cambiar: (cambio: CambioEstado) => Respuesta<undefined>;
  readonly marcarTarea: (cambio: CambioEstado) => Respuesta<undefined>;
  readonly consultarReparto: ServicioReparto['consultar'];
  /** Envía solo lo que cambió; si no cambió nada, no llama a la API. */
  readonly guardarReparto: (reparto: Reparto, plan: Plan) => RespuestaReparto<undefined>;
}

/** Quien limpia solo dice si terminó. */
const deTarea = (estado: CambioEstado['nuevo']) => (estado === 'limpia' ? 'limpia' : 'sucia');

export const crearCasosLimpieza = (
  servicio: ServicioLimpieza,
  reparto: ServicioReparto,
): CasosLimpieza => ({
  consultar: servicio.consultar,
  cambiar: ({ habitacionId, nuevo, antes }) => servicio.cambiar(habitacionId, nuevo, antes),
  misTareas: servicio.misTareas,
  marcarTarea: ({ habitacionId, nuevo, antes }) =>
    servicio.marcarTarea(habitacionId, deTarea(nuevo), deTarea(antes)),
  consultarReparto: reparto.consultar,
  guardarReparto: async (visto, plan) => {
    const cambios = cambiosDe(visto, plan);
    return cambios.length === 0 ? exito(undefined) : reparto.guardar(visto.fecha, cambios);
  },
});

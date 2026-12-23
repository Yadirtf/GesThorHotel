import type { CambioEstado, Respuesta } from '../dominio/estado-limpieza';
import type { ServicioLimpieza } from './puertos/servicio-limpieza';

export interface CasosLimpieza extends Pick<ServicioLimpieza, 'consultar'> {
  readonly cambiar: (cambio: CambioEstado) => Respuesta<undefined>;
}

export const crearCasosLimpieza = (servicio: ServicioLimpieza): CasosLimpieza => ({
  consultar: servicio.consultar,
  cambiar: ({ habitacionId, nuevo, antes }) => servicio.cambiar(habitacionId, nuevo, antes),
});

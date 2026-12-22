import { validarNombre } from '../dominio/dispositivo';
import type { ServicioDispositivos } from './puertos/servicio-dispositivos';

export type CasosDispositivos = ServicioDispositivos;

/** La API decide; aquí solo se evita una llamada que de seguro fallará. */
export function crearCasosDispositivos(servicio: ServicioDispositivos): CasosDispositivos {
  return {
    listar: servicio.listar,
    quitar: servicio.quitar,
    marcar: async (escrito) => {
      const nombre = validarNombre(escrito);
      return nombre.ok ? servicio.marcar(nombre.valor) : nombre;
    },
  };
}

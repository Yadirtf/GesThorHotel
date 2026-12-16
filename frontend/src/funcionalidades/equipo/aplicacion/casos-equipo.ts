import { fallo } from '@gesthor/dominio';

import { validarInvitacion } from '../dominio/validar-invitacion';
import type { ServicioEquipo } from './puertos/servicio-equipo';

export type CasosEquipo = ServicioEquipo;

/** Casos del equipo: la API decide; aquí solo se evita una llamada que de seguro fallará. */
export function crearCasosEquipo(servicio: ServicioEquipo): CasosEquipo {
  return {
    ...servicio,
    async invitar(entrada) {
      const validada = validarInvitacion(entrada);
      if (!validada.ok) return fallo({ tipo: 'datos', campos: validada.error });
      return servicio.invitar(validada.valor);
    },
  };
}

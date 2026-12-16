import { fallo } from '@gesthor/dominio';

import { validarContrasenaNueva } from '../dominio/invitacion';
import type { ServicioInvitacion } from './puertos/servicio-invitacion';

export type CasosInvitacion = ServicioInvitacion & {
  /** Revisa la contraseña nueva contra el usuario de la invitación antes de llamar a la API. */
  readonly crearCuenta: (
    token: string,
    usuario: string,
    nombre: string,
    contrasena: string,
  ) => ReturnType<ServicioInvitacion['aceptar']>;
};

export function crearCasosInvitacion(servicio: ServicioInvitacion): CasosInvitacion {
  return {
    ...servicio,
    async crearCuenta(token, usuario, nombre, contrasena) {
      const nombreLimpio = nombre.trim().replace(/\s+/g, ' ');
      if (nombreLimpio.length < 2) {
        return fallo({ tipo: 'datos', campo: 'nombre', mensaje: 'Escribe tu nombre y apellido' });
      }
      const problema = validarContrasenaNueva(contrasena, usuario);
      if (problema) return fallo({ tipo: 'datos', campo: 'contrasena', mensaje: problema });
      return servicio.aceptar({ tipo: 'nueva', token, nombre: nombreLimpio, contrasena });
    },
  };
}

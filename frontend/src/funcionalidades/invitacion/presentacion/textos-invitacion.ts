import { ETIQUETA_ROL, esRolSede } from '@/compartido/dominio/roles';

import type { ErrorInvitacion, VistaInvitacion } from '../dominio/invitacion';

export const primerNombre = (nombre: string): string => nombre.trim().split(/\s+/)[0] ?? nombre;

/** «Centro · Recepción»: la API manda el rol como texto; uno desconocido se muestra tal cual. */
export const textoRol = ({ sede, rol }: VistaInvitacion['roles'][number]): string =>
  `${sede} · ${esRolSede(rol) ? ETIQUETA_ROL[rol] : rol}`;

/** Qué decir cuando no se pudo aceptar. Los de campo van junto al campo, no aquí. */
export function avisoInvitacion(error: ErrorInvitacion): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'credenciales':
      return {
        titulo: 'El usuario o la contraseña no coinciden',
        detalle: 'Usa el correo o usuario y la contraseña con los que ya entras a GesThorHotel.',
      };
    case 'verificacion':
      return {
        titulo: 'Confirma que no eres un robot',
        detalle:
          'Hubo muchos intentos con esa cuenta. Completa la verificación de seguridad de abajo y te unirás enseguida.',
      };
    case 'aviso':
      return { titulo: 'No se pudo completar', detalle: error.mensaje };
    case 'datos':
      return { titulo: 'Revisa lo que escribiste', detalle: error.mensaje };
    case 'sin-conexion':
      return {
        titulo: 'No hay conexión',
        detalle: 'Revisa tu internet y vuelve a tocar el botón. Lo que escribiste sigue aquí.',
      };
    case 'invalida':
      return {
        titulo: 'Este enlace ya no sirve',
        detalle: 'Pide a quien te invitó que genere uno nuevo desde Tu equipo.',
      };
    case 'inesperado':
      return {
        titulo: 'Algo falló de nuestro lado',
        detalle: 'Vuelve a intentarlo en unos segundos. Si sigue pasando, avisa a quien te invitó.',
      };
  }
}

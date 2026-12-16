import type { Resultado } from '@gesthor/dominio';

import type { Aceptacion, ErrorInvitacion, VistaInvitacion } from '../../dominio/invitacion';

/** El enlace de invitación en la API. Rutas públicas: el token es la única credencial. */
export interface ServicioInvitacion {
  readonly consultar: (token: string) => Promise<Resultado<VistaInvitacion, ErrorInvitacion>>;
  /** Devuelve el usuario con el que entrará (null si se unió con una cuenta que ya tenía). */
  readonly aceptar: (aceptacion: Aceptacion) => Promise<Resultado<string | null, ErrorInvitacion>>;
}

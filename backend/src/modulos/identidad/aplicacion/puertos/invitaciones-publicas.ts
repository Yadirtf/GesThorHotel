/** Lo que ve quien abre el enlace antes de aceptar: de qué hotel, con qué nombre y usuario, y sus sedes. */
export interface VistaInvitacion {
  readonly empresa: string;
  readonly nombre: string;
  readonly usuario: string;
  readonly venceEn: Date;
  readonly roles: readonly { readonly sede: string; readonly rol: string }[];
}

export type CuentaQueAcepta =
  | {
      readonly tipo: 'nueva';
      readonly cuentaId: string;
      readonly nombre: string;
      readonly hash: string;
    }
  | { readonly tipo: 'existente'; readonly cuentaId: string };

export type ResultadoAceptacion =
  | { readonly resultado: 'aceptada'; readonly usuario: string | null }
  | { readonly resultado: 'invalida' | 'ya_miembro' | 'suspendida' | 'sin_verificar' };

/**
 * Invitaciones vistas desde fuera de una empresa, por su token (plataforma.ver_invitacion y aceptar_invitacion,
 * con gesthor_sesion). El token nunca se guarda: la infraestructura lo convierte en su SHA-256.
 */
export interface InvitacionesPublicas {
  ver(token: string): Promise<VistaInvitacion | null>;
  aceptar(token: string, cuenta: CuentaQueAcepta): Promise<ResultadoAceptacion>;
}

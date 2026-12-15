import type { Resultado } from '@gesthor/dominio';

import type { CredencialesEntrada, ErrorSesion, Perfil } from '../../dominio/sesion';

/** Lo que la sesión pide a la API. El adaptador guarda el token de acceso donde el cliente HTTP lo lee. */
export interface ServicioSesion {
  /** Abre la sesión; devuelve cuándo vence el token de acceso. */
  readonly entrar: (credenciales: CredencialesEntrada) => Promise<Resultado<Date, ErrorSesion>>;
  /** Cambia el refresh de la cookie por un token nuevo. */
  readonly renovar: () => Promise<Resultado<Date, ErrorSesion>>;
  readonly perfil: () => Promise<Resultado<Perfil, ErrorSesion>>;
  /** Cierra la sesión en el servidor. Si la API no lo confirma, falla y la sesión sigue abierta. */
  readonly cerrar: () => Promise<Resultado<void, ErrorSesion>>;
}

/** Lo que se guarda al crear una cuenta: la contraseña ya viaja como hash Argon2id, nunca en claro. */
export interface CuentaNueva {
  readonly correo: string;
  readonly nombre: string;
  readonly hash: string;
}

/** Lo que se lee de una cuenta para comprobar su contraseña. El hash nunca sale de identidad. */
export interface Credencial {
  readonly cuentaId: string;
  readonly hash: string;
  readonly estado: 'sin-verificar' | 'activa' | 'suspendida';
}

export interface RepositorioCredenciales {
  /** La credencial del correo ya normalizado, o null si no existe. */
  leer(correo: string): Promise<Credencial | null>;
}

export const REPOSITORIO_CREDENCIALES = Symbol('RepositorioCredenciales');

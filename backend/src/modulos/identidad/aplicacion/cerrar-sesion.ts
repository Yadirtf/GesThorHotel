import type { RepositorioSesiones } from './puertos/sesiones';

/** Revoca en el servidor la sesión del refresh. Sin refresh no hay nada que cerrar. */
export class CerrarSesion {
  constructor(private readonly sesiones: RepositorioSesiones) {}

  async ejecutar(refresh: string | null): Promise<void> {
    if (refresh !== null) await this.sesiones.cerrar(refresh);
  }
}

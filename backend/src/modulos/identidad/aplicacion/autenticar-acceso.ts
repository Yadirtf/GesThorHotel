import type { ReclamosAcceso } from '../dominio/acceso';
import type { FirmadorTokens } from './puertos/firmador';
import type { RepositorioSesiones, SesionEnCurso } from './puertos/sesiones';

/**
 * Lo que hace la guarda en cada petición: el token debe ser auténtico y su sesión seguir viva, con la cuenta
 * como miembro activo de la empresa. Así cerrar sesión o dar de baja a alguien vale al instante (ADR-0012).
 */
export class AutenticarAcceso {
  constructor(
    private readonly firmador: FirmadorTokens | null,
    private readonly sesiones: RepositorioSesiones,
  ) {}

  async ejecutar(token: string): Promise<(ReclamosAcceso & SesionEnCurso) | null> {
    const reclamos = this.firmador ? await this.firmador.verificar(token) : null;
    if (reclamos === null) return null;
    const enCurso = await this.sesiones.enCurso(reclamos);
    return enCurso && { ...reclamos, ...enCurso };
  }
}

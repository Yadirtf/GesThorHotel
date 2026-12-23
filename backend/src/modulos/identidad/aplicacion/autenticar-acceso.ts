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

  /** `cuentaUso`: false en lo que la app consulta sola (#81). */
  async ejecutar(
    token: string,
    cuentaUso = true,
  ): Promise<(ReclamosAcceso & SesionEnCurso) | null> {
    const reclamos = this.firmador ? await this.firmador.verificar(token) : null;
    if (reclamos === null) return null;
    const enCurso = await this.sesiones.enCurso(reclamos, cuentaUso);
    return enCurso && { ...reclamos, ...enCurso };
  }
}

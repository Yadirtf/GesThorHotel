import { type Permiso, permisosDe } from '../../../compartido/dominio/permisos';
import { accesosDeSesion, type RepositorioAccesos, type SesionQuePide } from './puertos/accesos';

/**
 * Lo que alguien puede hacer en una sede, para quien no pasa por la guarda de autorización. Vacío si no es miembro
 * activo o la sede no es suya: no se distingue, para no delatar si existe.
 */
export class ConsultarAccesoASede {
  constructor(private readonly accesos: RepositorioAccesos) {}

  async ejecutar(quien: SesionQuePide, sedeId: string): Promise<readonly Permiso[]> {
    const miembro = accesosDeSesion(quien, await this.accesos.leer(quien));
    const sede = miembro?.sedes.find((s) => s.sedeId === sedeId.toLowerCase());
    return sede ? permisosDe(sede.rol) : [];
  }
}

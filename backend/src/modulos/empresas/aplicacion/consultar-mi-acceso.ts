import { type Permiso, permisosDe, type RolEfectivo } from '../../../compartido/dominio/permisos';
import type { QuienPide, RepositorioAccesos } from './puertos/accesos';

export interface MiAcceso {
  /** El miembro que pide: la app lo marca con «Tú» y no le ofrece cambiarse a sí mismo. */
  readonly miembroId: string | null;
  readonly esDueno: boolean;
  readonly sedes: readonly {
    readonly sedeId: string;
    readonly nombre: string;
    readonly rol: RolEfectivo;
    readonly permisos: readonly Permiso[];
  }[];
}

/**
 * Las sedes a las que entra quien pide, con su rol y permisos en cada una: la app arma con esto el selector de
 * sede y el menú. Mostrar u ocultar es comodidad; quien decide es la guarda en cada petición (ADR-0013).
 */
export class ConsultarMiAcceso {
  constructor(private readonly accesos: RepositorioAccesos) {}

  async ejecutar(quien: QuienPide): Promise<MiAcceso> {
    const miembro = await this.accesos.leer(quien);
    if (!miembro) return { miembroId: null, esDueno: false, sedes: [] };
    return {
      miembroId: miembro.miembroId,
      esDueno: miembro.esDueno,
      sedes: miembro.sedes.map((s) => ({ ...s, permisos: permisosDe(s.rol) })),
    };
  }
}

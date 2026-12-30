import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { type Permiso, permisosDe } from '../../../compartido/dominio/permisos';
import { accesosDeSesion, type RepositorioAccesos, type SesionQuePide } from './puertos/accesos';

export type ErrorAcceso = ErrorDominio<'acceso.denegado' | 'sede.elegir'>;

/** El mismo error exista o no la sede, sea de otra empresa o falte el rol: no se delata nada. */
const denegado = (): ErrorAcceso =>
  errorDominio('acceso.denegado', 'Tu rol en esta sede no te permite hacer esto');

/**
 * Decide si quien pide puede usar un permiso en la sede pedida (ADR-0013). Sin sede pedida sirve su única sede;
 * con varias, debe elegir. El dueño tiene todos los permisos en todas las sedes.
 */
export class ResolverAcceso {
  constructor(private readonly accesos: RepositorioAccesos) {}

  async ejecutar(
    quien: SesionQuePide,
    sedePedida: string | null,
    permiso: Permiso,
  ): Promise<Resultado<AccesoDePeticion, ErrorAcceso>> {
    const miembro = accesosDeSesion(quien, await this.accesos.leer(quien));
    if (!miembro || miembro.sedes.length === 0) return fallo(denegado());
    const sede =
      sedePedida === null
        ? miembro.sedes.length === 1
          ? miembro.sedes[0]
          : undefined
        : miembro.sedes.find((s) => s.sedeId === sedePedida.toLowerCase());
    if (!sede) {
      return fallo(
        sedePedida === null
          ? errorDominio('sede.elegir', 'Elige en qué sede vas a trabajar')
          : denegado(),
      );
    }
    const permisos = permisosDe(sede.rol);
    if (!permisos.includes(permiso)) return fallo(denegado());
    return exito({
      miembroId: miembro.miembroId,
      esDueno: miembro.esDueno,
      sedeActivaId: sede.sedeId,
      rol: sede.rol,
      permisos,
      sedes: miembro.sedes,
      soloLectura: quien.metodo === 'soporte',
    });
  }
}

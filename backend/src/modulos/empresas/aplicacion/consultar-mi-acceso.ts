import type { CodigoModulo } from '@gesthor/catalogo';
import { contextoDe } from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { SedeAccesible } from '../../../compartido/dominio/acceso';
import {
  MODULO_DE_PERMISO,
  modulosOpcionalesDe,
  type Permiso,
  permisosDe,
} from '../../../compartido/dominio/permisos';
import {
  accesosDeSesion,
  type AccesosMiembro,
  type QuienPide,
  type RepositorioAccesos,
  type SesionQuePide,
} from './puertos/accesos';
import type { EstadoModuloSede, ModulosDeSede } from './puertos/modulos-de-sede';

export interface ModuloVisible {
  readonly codigo: CodigoModulo;
  readonly estado: Exclude<EstadoModuloSede, 'sin-contratar'>;
}

export interface MiAcceso {
  /** El miembro que pide: la app lo marca con «Tú» y no le ofrece cambiarse a sí mismo. */
  readonly miembroId: string | null;
  readonly esDueno: boolean;
  readonly sedes: readonly (SedeAccesible & {
    readonly permisos: readonly Permiso[];
    /** Los opcionales que esa sede tiene o tuvo, y que su rol puede usar. El núcleo no va: está siempre. */
    readonly modulos: readonly ModuloVisible[];
  })[];
}

/**
 * Las sedes a las que entra quien pide, con su rol, sus permisos y sus módulos en cada una: la app arma con esto el
 * selector de sede y el menú (#68). Mostrar u ocultar es comodidad; quien decide es la guarda en cada petición.
 */
export class ConsultarMiAcceso {
  constructor(
    private readonly accesos: RepositorioAccesos,
    private readonly modulos: ModulosDeSede,
    private readonly moduloDe: Readonly<Record<Permiso, CodigoModulo>> = MODULO_DE_PERMISO,
  ) {}

  async ejecutar(quien: SesionQuePide): Promise<MiAcceso> {
    const miembro = accesosDeSesion(quien, await this.accesos.leer(quien));
    if (!miembro) return { miembroId: null, esDueno: false, sedes: [] };
    const modulosDe = await this.leerModulos(quien, miembro);
    return {
      miembroId: miembro.miembroId,
      esDueno: miembro.esDueno,
      sedes: miembro.sedes.map((sede) => ({
        ...sede,
        permisos: permisosDe(sede.rol),
        modulos: modulosDe(sede),
      })),
    };
  }

  /** Cada quien ve solo los módulos de sus permisos: qué más contrató el hotel no es asunto de un empleado. */
  private async leerModulos(quien: QuienPide, miembro: AccesosMiembro) {
    const suyos = ({ rol }: SedeAccesible) => modulosOpcionalesDe(permisosDe(rol), this.moduloDe);
    const todos = [...new Set(miembro.sedes.flatMap(suyos))];
    const [primera] = miembro.sedes;
    if (!primera || todos.length === 0) return () => [];
    const estadoDe = await this.modulos.ejecutar(
      contextoDe({
        ...quien,
        // Aquí no hay sede activa: se leen todas a la vez y la primera solo llena el contexto.
        acceso: {
          ...miembro,
          sedeActivaId: primera.sedeId,
          rol: primera.rol,
          permisos: [],
          soloLectura: true,
        },
      }),
      todos,
    );
    return (sede: SedeAccesible): readonly ModuloVisible[] =>
      suyos(sede).flatMap((codigo) => {
        const estado = estadoDe(sede.sedeId, codigo);
        return estado === 'sin-contratar' ? [] : [{ codigo, estado }];
      });
  }
}

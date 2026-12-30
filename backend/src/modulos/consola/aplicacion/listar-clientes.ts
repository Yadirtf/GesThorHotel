import type { CodigoModulo } from '@gesthor/catalogo';
import { exito, fallo, type Resultado } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { type ErrorConsola, errorConsola } from '../dominio/errores-consola';
import type {
  HotelListado,
  ListaDeHoteles,
  ModulosDeClientes,
  PlanDeCliente,
  PlanesDeClientes,
} from './puertos/clientes';

export const CLIENTES_POR_PAGINA = 25;

export interface Cliente extends HotelListado {
  /** null: nunca ha pagado uno. */
  readonly plan: PlanDeCliente | null;
  /** Los activos, y en cuántas de sus sedes. */
  readonly modulos: readonly { readonly modulo: CodigoModulo; readonly sedes: number }[];
}

export interface PaginaClientes {
  readonly clientes: readonly Cliente[];
  /** Con qué seguir; null si no hay más. */
  readonly siguiente: string | null;
}

/** Los hoteles registrados con su plan y sus módulos, para quien administra la plataforma (#112). Tres lecturas por página. */
export class ListarClientes {
  constructor(
    private readonly hoteles: ListaDeHoteles,
    private readonly planes: PlanesDeClientes,
    private readonly modulos: ModulosDeClientes,
  ) {}

  async ejecutar(
    sesion: SesionDeOperador,
    despuesDe: string | null,
  ): Promise<Resultado<PaginaClientes, ErrorConsola>> {
    // Uno de más: así se sabe si hay otra página.
    const leidos = await this.hoteles.leer(sesion, { despuesDe, cuantos: CLIENTES_POR_PAGINA + 1 });
    if (leidos === 'sin-permiso') return fallo(errorConsola('consola.solo_operador'));
    const pagina = leidos.slice(0, CLIENTES_POR_PAGINA);
    const ids = pagina.map((h) => h.hotelId);
    const [planes, modulos] = await Promise.all([
      this.planes.ejecutar(sesion, ids),
      this.modulos.ejecutar(sesion, ids),
    ]);
    if (planes === 'sin-permiso' || modulos === 'sin-permiso') {
      return fallo(errorConsola('consola.solo_operador'));
    }
    return exito({
      clientes: pagina.map((hotel) => ({
        ...hotel,
        plan: planes.get(hotel.hotelId) ?? null,
        modulos: contar(modulos.get(hotel.hotelId) ?? []),
      })),
      siguiente: leidos.length > pagina.length ? (ids.at(-1) ?? null) : null,
    });
  }
}

const contar = (activos: readonly { readonly modulo: CodigoModulo }[]): Cliente['modulos'] =>
  [...new Set(activos.map((a) => a.modulo))].map((modulo) => ({
    modulo,
    sedes: activos.filter((a) => a.modulo === modulo).length,
  }));

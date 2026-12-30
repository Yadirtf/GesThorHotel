import { exito, fallo, type Resultado } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { type ErrorConsola, errorConsola } from '../dominio/errores-consola';
import { conModulos, hotelDe, type HotelConModulos, paraLeer } from './modulos-del-hotel';
import type { PlanDeCliente, PlanesDeClientes } from './puertos/clientes';
import type {
  BuscadorDeHoteles,
  CambioDeModulo,
  HistorialDeModulos,
  LectorDeModulos,
} from './puertos/cortesias';

export interface Ficha extends HotelConModulos {
  /** null: nunca ha pagado uno. */
  readonly plan: PlanDeCliente | null;
  /** Lo último que se dio o se retiró, primero lo más nuevo. */
  readonly historial: readonly CambioDeModulo[];
}

export const CAMBIOS_EN_LA_FICHA = 20;

/** Un cliente con su plan y los módulos de cada sede, para quien administra la plataforma (#112). */
export class VerFicha {
  constructor(
    private readonly hoteles: BuscadorDeHoteles,
    private readonly coberturas: LectorDeModulos,
    private readonly planes: PlanesDeClientes,
    private readonly historial: HistorialDeModulos,
  ) {}

  async ejecutar(
    sesion: SesionDeOperador,
    hotelId: string,
  ): Promise<Resultado<Ficha, ErrorConsola>> {
    const encontrado = hotelDe(
      await this.hoteles.porId(sesion, hotelId),
      'consola.hotel_inexistente',
    );
    if (!encontrado.ok) return encontrado;
    const contexto = paraLeer(sesion, encontrado.valor);
    const [hotel, planes, historial] = await Promise.all([
      conModulos(this.coberturas, sesion, encontrado.valor),
      this.planes.ejecutar(sesion, [hotelId]),
      contexto ? this.historial.ultimos(contexto, CAMBIOS_EN_LA_FICHA) : [],
    ]);
    if (planes === 'sin-permiso') return fallo(errorConsola('consola.solo_operador'));
    return exito({ ...hotel, plan: planes.get(hotel.hotelId) ?? null, historial });
  }
}

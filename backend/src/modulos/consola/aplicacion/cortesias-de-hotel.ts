import { type ErrorDominio, exito, fallo, Nit, type Resultado } from '@gesthor/dominio';
import { contextoDeOperador } from '../../../compartido/aplicacion/acceso/contexto-de-operador';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { type ErrorConsola, errorConsola } from '../dominio/errores-consola';
import { conModulos, hotelDe, type HotelConModulos } from './modulos-del-hotel';
import type {
  BuscadorDeHoteles,
  Cortesia,
  DadorDeCortesias,
  HotelEncontrado,
  LectorDeModulos,
  RetiradorDeCortesias,
  Retiro,
} from './puertos/cortesias';

export interface SedeDeHotel {
  readonly hotelId: string;
  readonly sedeId: string;
}

/**
 * Las pruebas y los regalos de un hotel, para quien administra la plataforma (#74). Cada petición dice de qué hotel y la
 * base comprueba la sesión al resolverlo: no queda abierto un permiso sobre el hotel entre una y otra.
 */
export class CortesiasDeHotel {
  constructor(
    private readonly hoteles: BuscadorDeHoteles,
    private readonly coberturas: LectorDeModulos,
    private readonly dar: DadorDeCortesias,
    private readonly quitar: RetiradorDeCortesias,
  ) {}

  async consultar(
    sesion: SesionDeOperador,
    escrito: string,
  ): Promise<Resultado<HotelConModulos, ErrorConsola>> {
    const nit = Nit.deTexto(escrito);
    if (!nit.ok) return fallo(errorConsola('consola.nit_invalido'));
    const hotel = hotelDe(
      await this.hoteles.porNit(sesion, nit.valor),
      'consola.hotel_no_encontrado',
    );
    if (!hotel.ok) return hotel;
    return exito(await conModulos(this.coberturas, sesion, hotel.valor));
  }

  /** Da el módulo en una sede y devuelve el hotel como quedó. */
  async otorgar(
    sesion: SesionDeOperador,
    donde: SedeDeHotel,
    cortesia: Cortesia,
  ): Promise<Resultado<HotelConModulos, ErrorDominio>> {
    const sede = await this.sede(sesion, donde);
    if (!sede.ok) return sede;
    const { hotel, contexto } = sede.valor;
    const dado = await this.dar.ejecutar(contexto, cortesia);
    if (!dado.ok) return dado;
    return exito(await conModulos(this.coberturas, sesion, hotel, dado.valor[0]?.desde));
  }

  /** Retira pruebas y regalos de una sede (#112) y devuelve el hotel como quedó. */
  async retirar(
    sesion: SesionDeOperador,
    donde: SedeDeHotel,
    retiro: Retiro,
  ): Promise<Resultado<HotelConModulos, ErrorDominio>> {
    const sede = await this.sede(sesion, donde);
    if (!sede.ok) return sede;
    const { hotel, contexto } = sede.valor;
    const retirado = await this.quitar.ejecutar(contexto, retiro);
    if (!retirado.ok) return retirado;
    return exito(await conModulos(this.coberturas, sesion, hotel, retirado.valor[0]?.desde));
  }

  private async sede(
    sesion: SesionDeOperador,
    { hotelId, sedeId }: SedeDeHotel,
  ): Promise<Resultado<{ hotel: HotelEncontrado; contexto: ContextoEmpresa }, ErrorConsola>> {
    const encontrado = await this.hoteles.porId(sesion, hotelId);
    const hotel = hotelDe(encontrado, 'consola.hotel_inexistente');
    if (!hotel.ok) return hotel;
    if (!hotel.valor.sedes.some((s) => s.sedeId === sedeId)) {
      return fallo(errorConsola('consola.sede_no_encontrada'));
    }
    const sedes = { activa: sedeId, permitidas: [sedeId] };
    const contexto = contextoDeOperador(sesion, hotel.valor.hotelId, sedes, false);
    return exito({ hotel: hotel.valor, contexto });
  }
}

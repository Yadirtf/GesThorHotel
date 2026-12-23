import { type ErrorDominio, exito, fallo, Nit, type Resultado } from '@gesthor/dominio';
import { contextoDeOperador } from '../../../compartido/aplicacion/acceso/contexto-de-operador';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { type ErrorConsola, errorConsola } from '../dominio/errores-consola';
import type {
  BuscadorDeHoteles,
  Cortesia,
  DadorDeCortesias,
  HotelEncontrado,
  LectorDeModulos,
  ModuloDeSede,
} from './puertos/cortesias';

export interface HotelConModulos extends Omit<HotelEncontrado, 'empresaId'> {
  readonly nit: string;
  readonly coberturas: readonly ModuloDeSede[];
}

/**
 * Las pruebas y los regalos de un hotel, para quien administra la plataforma (#74). Cada petición lleva el NIT y la base
 * comprueba la sesión al resolverlo: no queda abierto un permiso sobre el hotel entre una y otra.
 */
export class CortesiasDeHotel {
  constructor(
    private readonly hoteles: BuscadorDeHoteles,
    private readonly coberturas: LectorDeModulos,
    private readonly dar: DadorDeCortesias,
  ) {}

  async consultar(
    sesion: SesionDeOperador,
    nit: string,
  ): Promise<Resultado<HotelConModulos, ErrorConsola>> {
    const encontrado = await this.buscar(sesion, nit);
    if (!encontrado.ok) return encontrado;
    return exito(await this.conModulos(sesion, encontrado.valor.nit, encontrado.valor.hotel));
  }

  /** Da el módulo en una sede y devuelve el hotel como quedó. */
  async otorgar(
    sesion: SesionDeOperador,
    { nit, sedeId }: { readonly nit: string; readonly sedeId: string },
    cortesia: Cortesia,
  ): Promise<Resultado<HotelConModulos, ErrorDominio>> {
    const encontrado = await this.buscar(sesion, nit);
    if (!encontrado.ok) return encontrado;
    const { hotel } = encontrado.valor;
    if (!hotel.sedes.some((s) => s.sedeId === sedeId)) {
      return fallo(errorConsola('consola.sede_no_encontrada'));
    }
    const contexto = contextoDeOperador(
      sesion,
      hotel.empresaId,
      { activa: sedeId, permitidas: [sedeId] },
      false,
    );
    const dado = await this.dar.ejecutar(contexto, cortesia);
    if (!dado.ok) return dado;
    return exito(await this.conModulos(sesion, encontrado.valor.nit, hotel, dado.valor[0]?.desde));
  }

  private async buscar(
    sesion: SesionDeOperador,
    escrito: string,
  ): Promise<Resultado<{ nit: Nit; hotel: HotelEncontrado }, ErrorConsola>> {
    const nit = Nit.deTexto(escrito);
    if (!nit.ok) return fallo(errorConsola('consola.nit_invalido'));
    const hotel = await this.hoteles.porNit(sesion, nit.valor);
    if (hotel === 'sin-permiso') return fallo(errorConsola('consola.solo_operador'));
    if (hotel === null) return fallo(errorConsola('consola.hotel_no_encontrado'));
    return exito({ nit: nit.valor, hotel });
  }

  private async conModulos(
    sesion: SesionDeOperador,
    nit: Nit,
    { empresaId, razonSocial, sedes }: HotelEncontrado,
    noAntesDe?: Date,
  ): Promise<HotelConModulos> {
    const permitidas = sedes.map((s) => s.sedeId);
    const [activa] = permitidas;
    const coberturas = activa
      ? await this.coberturas.ejecutar(
          contextoDeOperador(sesion, empresaId, { activa, permitidas }, true),
          noAntesDe,
        )
      : [];
    return { nit: nit.base, razonSocial, sedes, coberturas };
  }
}

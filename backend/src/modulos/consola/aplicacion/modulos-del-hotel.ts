import { fallo, type Resultado, exito } from '@gesthor/dominio';
import { contextoDeOperador } from '../../../compartido/aplicacion/acceso/contexto-de-operador';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  type CodigoErrorConsola,
  type ErrorConsola,
  errorConsola,
} from '../dominio/errores-consola';
import type { HotelEncontrado, LectorDeModulos, ModuloDeSede } from './puertos/cortesias';

/** Un hotel con lo que cada una de sus sedes activas tiene o tuvo. */
export interface HotelConModulos extends HotelEncontrado {
  readonly coberturas: readonly ModuloDeSede[];
}

/** Lo que respondió el buscador: `siNoEsta` es el error cuando no hay tal hotel. */
export function hotelDe(
  encontrado: HotelEncontrado | null | 'sin-permiso',
  siNoEsta: CodigoErrorConsola,
): Resultado<HotelEncontrado, ErrorConsola> {
  if (encontrado === 'sin-permiso') return fallo(errorConsola('consola.solo_operador'));
  return encontrado ? exito(encontrado) : fallo(errorConsola(siNoEsta));
}

/** El contexto de lectura de todas sus sedes activas; null si no tiene ninguna. */
export function paraLeer(sesion: SesionDeOperador, hotel: HotelEncontrado): ContextoEmpresa | null {
  const permitidas = hotel.sedes.map((s) => s.sedeId);
  const [activa] = permitidas;
  return activa ? contextoDeOperador(sesion, hotel.hotelId, { activa, permitidas }, true) : null;
}

/** Lee sus módulos ahora o, si es después, en `noAntesDe`. */
export async function conModulos(
  coberturas: LectorDeModulos,
  sesion: SesionDeOperador,
  hotel: HotelEncontrado,
  noAntesDe?: Date,
): Promise<HotelConModulos> {
  const contexto = paraLeer(sesion, hotel);
  if (!contexto) return { ...hotel, coberturas: [] };
  return { ...hotel, coberturas: await coberturas.ejecutar(contexto, noAntesDe) };
}

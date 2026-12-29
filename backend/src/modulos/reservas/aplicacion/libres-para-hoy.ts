import { type Fecha, sumarDias } from '@gesthor/dominio';
import { DIAS_PARA_ANOTARLA } from '../dominio/llegada';
import type { Noches } from '../dominio/noches';
import { dondeCaben } from './donde-caben';
import { listasDe } from './habitaciones-listas';
import type { HabitacionDelCalendario, PlanoDeLaSede } from './puertos/calendario';
import type { LecturaParaPreparar } from './puertos/llegadas';

export type HabitacionParaHoy = Pick<
  HabitacionDelCalendario,
  'habitacionId' | 'numero' | 'tipoId' | 'estado'
> & {
  /** Limpia y sin que nadie la usara después: se puede entregar ya. */
  readonly lista: boolean;
  /** Quien ya debía salir no tiene check-out: puede seguir adentro. Avisa, no impide: pudo irse sin anotarse. */
  readonly porSalir: boolean;
};

/** Las que se pueden ocupar desde ya esas noches, también las que faltan por limpiar (#103). */
export async function libresParaHoy(
  lectura: LecturaParaPreparar,
  plano: PlanoDeLaSede,
  estadia: Noches & { readonly personas: number },
  hoy: Fecha,
): Promise<readonly HabitacionParaHoy[]> {
  const adentro = await lectura.adentro(sumarDias(hoy, -DIAS_PARA_ANOTARLA), hoy);
  const caben = await dondeCaben(lectura, plano, estadia, hoy);
  // De madrugada puede haber entrado alguien con la noche de hoy: la de ayer se ve libre y no lo está.
  const libres = caben.filter((h) => (adentro.get(h.habitacionId) ?? hoy) <= hoy);
  const ids = libres.map((h) => h.habitacionId);
  const listas = await listasDe(lectura, ids, null, hoy);
  return libres.map(({ habitacionId, numero, tipoId, estado }) => ({
    ...{ habitacionId, numero, tipoId, estado },
    lista: listas.has(habitacionId),
    porSalir: adentro.has(habitacionId),
  }));
}

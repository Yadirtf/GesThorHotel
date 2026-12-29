import type { Fecha } from '@gesthor/dominio';
import { dejaDeValer, estaLimpia } from '../dominio/llegada';
import type { LecturaDeLlegada } from './puertos/llegadas';

/** De esas, las que están limpias y nadie usó después: se pueden entregar ya (#98). */
export async function listasDe(
  lectura: LecturaDeLlegada,
  habitacionIds: readonly string[],
  reservaId: string | null,
  hoy: Fecha,
): Promise<ReadonlySet<string>> {
  const marcas = await lectura.marcas(habitacionIds);
  const limpias = [...marcas].flatMap(([habitacionId, marca]) =>
    estaLimpia(marca) ? [{ habitacionId, desde: dejaDeValer(marca) }] : [],
  );
  if (limpias.length === 0) return new Set();
  const usadas = await lectura.usadas(limpias, reservaId, hoy);
  return new Set(limpias.map((h) => h.habitacionId).filter((id) => !usadas.has(id)));
}

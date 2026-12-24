import { fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import { sigueVivo, sinConfirmar } from '../dominio/bloqueo';
import type { TipoConHabitaciones } from '../dominio/disponibilidad';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { cuantasPorTipo, type HabitacionPedida } from '../dominio/grupo';
import { tocaSinServicio } from '../dominio/fuera-de-servicio';
import type { Noches } from '../dominio/noches';
import { repartirHabitaciones } from '../dominio/repartir-habitaciones';
import type { CambiosGrupos } from './puertos/grupos';

interface PorTomar extends Noches {
  readonly grupoId: string;
  readonly habitaciones: readonly HabitacionPedida[];
  readonly bloqueoId?: string | undefined;
}
type Lugares = Resultado<ReadonlyMap<string, string>, ErrorReserva>;

/** Qué habitación recibe cada reserva de un grupo: de lo que tenía apartado, o de lo libre (#93). */
export const tomarHabitaciones = (
  cambios: CambiosGrupos,
  pedido: PorTomar,
  tipos: readonly TipoConHabitaciones[],
  hoy: Fecha,
): Promise<Lugares> =>
  pedido.bloqueoId === undefined
    ? deLoLibre(cambios, pedido, tipos, hoy)
    : deLoApartado(cambios, { ...pedido, bloqueoId: pedido.bloqueoId }, tipos, hoy);

async function deLoLibre(
  cambios: CambiosGrupos,
  { habitaciones, entrada, salida }: PorTomar,
  tipos: readonly TipoConHabitaciones[],
  hoy: Fecha,
): Promise<Lugares> {
  const activas = await cambios.retenerActivas([...cuantasPorTipo(habitaciones).keys()]);
  const ocupadas = await cambios.ocupadas({ entrada, salida }, hoy);
  const alFinal = await cambios.fueraDeServicio();
  return repartirHabitaciones(habitaciones, { activas, ocupadas, alFinal }, tipos);
}

/** Todas o ninguna. Las que no se confirmen siguen apartadas hasta su fecha. */
async function deLoApartado(
  cambios: CambiosGrupos,
  { bloqueoId, grupoId, habitaciones, entrada, salida }: PorTomar & { readonly bloqueoId: string },
  tipos: readonly TipoConHabitaciones[],
  hoy: Fecha,
): Promise<Lugares> {
  const bloqueo = await cambios.leerBloqueo(bloqueoId);
  // De otro grupo o con otras noches se responde igual que si no existiera.
  const esSuyo =
    bloqueo?.grupoId === grupoId && bloqueo.entrada === entrada && bloqueo.salida === salida;
  if (!esSuyo) return fallo(errorReserva('bloqueo.no_encontrado'));
  if (!sigueVivo(bloqueo, hoy)) return fallo(errorReserva('bloqueo.ya_liberado'));
  const pendientes = sinConfirmar(bloqueo.habitaciones);
  const suyas = new Set(pendientes.map((h) => h.habitacionId));
  // Retenidas como las libres: si alguna ya no está activa, no se vende.
  const activas = new Map(
    [...(await cambios.retenerActivas([...cuantasPorTipo(habitaciones).keys()]))].map(
      ([tipoId, ids]) => [tipoId, ids.filter((id) => suyas.has(id))],
    ),
  );
  const alFinal = await cambios.fueraDeServicio();
  // Tampoco lo prometido se entrega dañado esta noche (ADR-0018).
  const ocupadas = tocaSinServicio({ entrada, salida }, hoy) ? alFinal : new Set<string>();
  const lugares = repartirHabitaciones(habitaciones, { activas, ocupadas, alFinal }, tipos);
  if (!lugares.ok) return lugares;
  const tomadas = [...lugares.valor.values()];
  await cambios.confirmarApartadas(bloqueoId, tomadas, tomadas.length === pendientes.length);
  return lugares;
}

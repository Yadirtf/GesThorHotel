import type { Fecha } from '@gesthor/dominio';
import { salidaSiSeVa } from '../../../compartido/dominio/salida-del-huesped';
import type { CodigoErrorFolio } from './errores-folio';
import type { Cuenta } from './folio';
import { trasladadoDe, type Traslado } from './traslado';

type LoQueSeAcorta = Pick<Cuenta, 'cancelacion' | 'cierre' | 'primeraNoche' | 'salida'>;

/** Hasta qué día se le cobraría si se fuera hoy; null: no se le quitaría ninguna noche. */
export function siSeVaHoy(
  { cancelacion, cierre, primeraNoche, salida }: LoQueSeAcorta,
  hoy: Fecha,
): Fecha | null {
  if (cancelacion || cierre || primeraNoche === null) return null;
  const nueva = salidaSiSeVa(primeraNoche, hoy);
  return nueva < salida ? nueva : null;
}

/**
 * Qué impide que se vaya antes, o null (#102, ADR-0036). Lo que ya debe una empresa no baja: primero se deshace el
 * traslado, que lo hace quien puede anular pagos (ADR-0033).
 */
export function impideSalirAntes(
  cuenta: LoQueSeAcorta,
  traslados: readonly Traslado[],
  pedida: Fecha,
  hoy: Fecha,
): CodigoErrorFolio | null {
  if (cuenta.cancelacion) return 'folio.reserva_no_encontrada';
  if (cuenta.cierre) return 'folio.estadia_cerrada';
  if (cuenta.primeraNoche === null) return 'salida.sin_llegada';
  const nueva = siSeVaHoy(cuenta, hoy);
  if (nueva === null) return 'salida.nada_por_quitar';
  if (nueva !== pedida) return 'salida.cambio_la_cuenta';
  return trasladadoDe(traslados).esCero() ? null : 'folio.deshacer_traslado';
}

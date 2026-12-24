import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorFolio, errorFolio } from './errores-folio';
import type { Movimiento } from './movimiento';

/** En cuántas cuentas se puede dividir la de una reserva. La 1 es la principal. */
export const MAX_CUENTAS = 5;
/** Una por cada vez que se divide: el tope frena a un programa, no a una persona, y mantiene rápida la lectura. */
export const MAX_VERSIONES = 200;

/** Qué porcentaje paga cada cuenta, de la 1 a la 5: enteros que suman 100. */
export type Porcentajes = readonly number[];
/** null: el hospedaje, o el cobro por cancelar. */
export type Cargo = string | null;

/** Cómo se reparte la cuenta hoy (ADR-0028). */
export interface Repartos {
  /** 0: nunca se ha dividido. */
  readonly version: number;
  /** Los que se han repartido alguna vez. El resto lo paga la cuenta 1. */
  readonly porCargo: ReadonlyMap<Cargo, Porcentajes>;
}
export interface RepartoDeCargo {
  readonly consumoId: Cargo;
  readonly porcentajes: Porcentajes;
}
export interface PedidoDeReparto {
  /** La de la pantalla: si otra persona repartió después, no se pisa. */
  readonly versionVista: number;
  readonly cargos: readonly RepartoDeCargo[];
}

export const SIN_DIVIDIR: Repartos = { version: 0, porCargo: new Map() };
const TODO_A_LA_PRIMERA: Porcentajes = [100, 0, 0, 0, 0];

export const repartoDe = ({ porCargo }: Repartos, cargo: Cargo): Porcentajes =>
  porCargo.get(cargo) ?? TODO_A_LA_PRIMERA;

/** La que paga el cargo entero; null si lo comparten. */
export const cuentaUnica = (partes: Porcentajes): number | null => partes.indexOf(100) + 1 || null;

const completos = (partes: Porcentajes): Porcentajes =>
  Array.from({ length: MAX_CUENTAS }, (_, i) => partes[i] ?? 0);
const iguales = (unos: Porcentajes, otros: Porcentajes): boolean =>
  unos.every((parte, i) => parte === otros[i]);
const validos = (partes: Porcentajes): boolean =>
  partes.length >= 1 &&
  partes.length <= MAX_CUENTAS &&
  partes.every((parte) => Number.isInteger(parte) && parte >= 0) &&
  partes.reduce((suma, parte) => suma + parte, 0) === 100;

/**
 * Los cargos que cambian; vacío si la cuenta ya está así, que es el mismo pedido repetido. Solo se reparte lo que se
 * cobra: ni lo anulado ni las anulaciones.
 */
export function cambiosDeReparto(
  repartos: Repartos,
  movimientos: readonly Movimiento[],
  { versionVista, cargos }: PedidoDeReparto,
): Resultado<readonly RepartoDeCargo[], ErrorFolio> {
  const distintos = new Set(cargos.map((c) => c.consumoId));
  if (distintos.size !== cargos.length || !cargos.every((c) => validos(c.porcentajes))) {
    return fallo(errorFolio('folio.reparto_invalido'));
  }
  const consumos = new Set(
    movimientos.filter((m) => m.tipo === 'consumo' && !m.anulacion).map((m) => m.id),
  );
  if (cargos.some(({ consumoId }) => consumoId !== null && !consumos.has(consumoId))) {
    return fallo(errorFolio('folio.movimiento_no_encontrado'));
  }
  const cambian = cargos
    .map((c) => ({ ...c, porcentajes: completos(c.porcentajes) }))
    .filter((c) => !iguales(c.porcentajes, repartoDe(repartos, c.consumoId)));
  if (cambian.length === 0) return exito([]);
  if (versionVista !== repartos.version) return fallo(errorFolio('folio.reparto_cambio'));
  const anulados = new Set(movimientos.map((m) => m.anulacion?.anulaId));
  if (cambian.some(({ consumoId }) => consumoId !== null && anulados.has(consumoId))) {
    return fallo(errorFolio('folio.ya_anulado'));
  }
  if (repartos.version >= MAX_VERSIONES) return fallo(errorFolio('folio.reparto_tope'));
  return exito(cambian);
}

export const conReparto = (
  { version, porCargo }: Repartos,
  cambian: readonly RepartoDeCargo[],
): Repartos => ({
  version: version + 1,
  porCargo: new Map([
    ...porCargo,
    ...cambian.map((c): [Cargo, Porcentajes] => [c.consumoId, c.porcentajes]),
  ]),
});

import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorFolio, errorFolio } from './errores-folio';
import { sumar } from './folio';
import type { Movimiento } from './movimiento';
import { type RepartoDeCargo, repartoDe, type Repartos } from './reparto';

/** De una lista: van a la actividad y no pueden traer datos de una persona. */
export const MOTIVOS_DE_TRASLADO = [
  'empresa-equivocada',
  'cambio-la-cuenta',
  'empresa-no-acepta',
] as const;
export type MotivoDeTraslado = (typeof MOTIVOS_DE_TRASLADO)[number];

/** Frena a un programa: una persona traslada una cuenta una vez, o dos si después aparece otro consumo. */
export const MAXIMO_TRASLADOS = 50;

/** Lo que faltaba en una cuenta y pasó a deberlo una empresa (#101, ADR-0033). No es un pago: no entró dinero. */
export interface TrasladoNuevo {
  readonly id: string;
  readonly reservaId: string;
  /** La que quedó en cero, de 1 a 5. */
  readonly cuenta: number;
  readonly companiaId: string;
  /** Negativo si deshace a otro. */
  readonly monto: Dinero;
  /** Los que tenía la empresa ese día: cambiar su crédito después no los mueve. */
  readonly plazoDias: number;
  readonly anulacion: { readonly anulaId: string; readonly motivo: MotivoDeTraslado } | null;
}
export type Traslado = TrasladoNuevo & { readonly registradoEn: Date };

/** Los que nadie ha deshecho. */
export function vivos(traslados: readonly Traslado[]): readonly Traslado[] {
  const deshechos = new Set(traslados.map((t) => t.anulacion?.anulaId));
  return traslados.filter((t) => !t.anulacion && !deshechos.has(t.id));
}

export const trasladadoDe = (traslados: readonly TrasladoNuevo[], cuenta?: number): Dinero =>
  sumar(traslados.filter((t) => cuenta === undefined || t.cuenta === cuenta).map((t) => t.monto));

export interface PedidoDeEmpresa {
  readonly reservaId: string;
  readonly cuenta: number;
  /** null: la que tenga la reserva, porque quien pide no puede verla. */
  readonly companiaId: string | null;
}

/**
 * El mismo pedido enviado otra vez. El valor no se mira: lo puso el servidor. Sin `seDice`, nombrar una empresa nunca
 * acierta: la respuesta diría cuál es.
 */
export const mismoTraslado = (
  { anulacion, ...previo }: Traslado,
  pedido: PedidoDeEmpresa,
  seDice: boolean,
): boolean =>
  anulacion === null &&
  previo.reservaId === pedido.reservaId &&
  previo.cuenta === pedido.cuenta &&
  (pedido.companiaId === null || (seDice && previo.companiaId === pedido.companiaId));

/**
 * Quién queda debiendo esa cuenta: la de la reserva, o la que ya la paga. Si no hay ninguna, elegirla sin que la reserva
 * lo diga es de quien también puede anular pagos. Sin `seDice`, nombrar la que ya paga se rechaza aunque sea esa.
 */
export function empresaQuePaga(
  propia: string | null,
  traslados: readonly Traslado[],
  { cuenta, companiaId: pedida }: Pick<PedidoDeEmpresa, 'cuenta' | 'companiaId'>,
  { autoriza, seDice }: { readonly autoriza: boolean; readonly seDice: boolean },
): Resultado<string, ErrorFolio> {
  const conocida = propia ?? vivos(traslados).find((t) => t.cuenta === cuenta)?.companiaId;
  if (conocida !== undefined) {
    return pedida === null || (seDice && pedida === conocida)
      ? exito(conocida)
      : fallo(errorFolio('folio.empresa_distinta'));
  }
  return pedida !== null && autoriza ? exito(pedida) : fallo(errorFolio('folio.sin_empresa'));
}

export interface CreditoDisponible {
  readonly archivada: boolean;
  /** null: paga al salir. */
  readonly credito: { readonly plazoDias: number; readonly cupo: Dinero | null } | null;
  /** Lo que ya debe en todas las sedes. */
  readonly deuda: Dinero;
}

/** Los días que tiene para pagar, si se le puede fiar ese valor. Llegar justo al tope se vale. */
export function plazoPara(
  monto: Dinero,
  { archivada, credito, deuda }: CreditoDisponible,
): Resultado<number, ErrorFolio> {
  if (archivada) return fallo(errorFolio('folio.empresa_archivada'));
  if (!credito) return fallo(errorFolio('folio.empresa_sin_credito'));
  return credito.cupo && deuda.sumar(monto).esMayorQue(credito.cupo)
    ? fallo(errorFolio('folio.cupo_excedido'))
    : exito(credito.plazoDias);
}

/** El inverso de un traslado; null si ya se deshizo por lo mismo. */
export function deshacerDe(
  traslados: readonly Traslado[],
  { trasladoId, motivo }: { readonly trasladoId: string; readonly motivo: MotivoDeTraslado },
  id: string,
): Resultado<TrasladoNuevo | null, ErrorFolio> {
  const original = traslados.find((t) => t.id === trasladoId);
  if (!original) return fallo(errorFolio('folio.traslado_no_encontrado'));
  if (original.anulacion) return fallo(errorFolio('folio.es_anulacion'));
  const previa = traslados.find((t) => t.anulacion?.anulaId === trasladoId);
  if (previa) {
    return previa.anulacion?.motivo === motivo
      ? exito(null)
      : fallo(errorFolio('folio.ya_anulado'));
  }
  return exito({
    ...original,
    id,
    monto: original.monto.negar(),
    anulacion: { anulaId: trasladoId, motivo },
  });
}

/**
 * Si algo anotado en ese momento ya iba en lo que pasó a deber una empresa, en alguna de esas cuentas. No se puede
 * quitar: ella quedaría debiendo de más, o por otra cosa del mismo valor.
 */
export const yaPaso = (
  traslados: readonly Traslado[],
  /** null: el hospedaje, que siempre va. */
  anotadoEn: Date | null,
  toca: (cuenta: number) => boolean,
): boolean =>
  vivos(traslados).some(
    (t) => toca(t.cuenta) && (anotadoEn === null || anotadoEn <= t.registradoEn),
  );

/** Si el reparto le quita a una cuenta parte de lo que ya se le pasó a la empresa. Lo que se consumió después sí se mueve. */
export const quitaLoTrasladado = (
  { movimientos, repartos, traslados }: ConTraslados,
  cambian: readonly RepartoDeCargo[],
): boolean =>
  cambian.some(({ consumoId, porcentajes }) => {
    const anotadoEn = movimientos.find((m) => m.id === consumoId)?.registradoEn ?? null;
    const antes = repartoDe(repartos, consumoId);
    return yaPaso(traslados, anotadoEn, (n) => (porcentajes[n - 1] ?? 0) < (antes[n - 1] ?? 0));
  });

interface ConTraslados {
  readonly movimientos: readonly Movimiento[];
  readonly repartos: Repartos;
  readonly traslados: readonly Traslado[];
}

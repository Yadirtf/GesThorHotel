import { Dinero, type Fecha } from '@gesthor/dominio';

/** Por qué se deshace lo que se le pasó a una empresa. */
export const MOTIVOS_DE_TRASLADO = [
  'empresa-equivocada',
  'cambio-la-cuenta',
  'empresa-no-acepta',
] as const;
export type MotivoDeTraslado = (typeof MOTIVOS_DE_TRASLADO)[number];

/** null en los tres: la hay, pero el huésped no dio permiso para decir cuál es. */
export interface EmpresaQuePaga {
  readonly companiaId: string | null;
  readonly razonSocial: string | null;
  readonly nit: string | null;
}
export interface EmpresaDeLaReserva extends EmpresaQuePaga {
  readonly archivada: boolean;
  /** Tiene plazo para pagar después. */
  readonly conCredito: boolean;
}

/** Lo que faltaba en una cuenta y ahora debe una empresa (#101). No es un pago: no entró dinero. */
export interface Traslado {
  readonly id: string;
  readonly cuenta: number;
  readonly companiaId: string | null;
  readonly razonSocial: string | null;
  readonly monto: Dinero;
  readonly registradoEn: Date;
  readonly deshecho: { readonly motivo: MotivoDeTraslado; readonly registradoEn: Date } | null;
}

export interface Traslados {
  /** La que se le factura a la reserva; null: no viene por ninguna. */
  readonly empresa: EmpresaDeLaReserva | null;
  /** Sin check-in, desde qué día se puede pasar; null: ya se puede. */
  readonly desde: Fecha | null;
  /** Del más antiguo al más nuevo. */
  readonly traslados: readonly Traslado[];
}

export interface PedidoDeTraslado {
  /** Lo genera la app: repetirlo no la pasa dos veces. */
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly cuenta: number;
  /** null: la que tenga la reserva, que no se puede ver. */
  readonly companiaId: string | null;
  /** Lo que faltaba en la pantalla: pasa eso o nada. */
  readonly saldoVisto: Dinero;
  /** Solo de la app, para decir a quién se le pasó. */
  readonly razonSocial: string | null;
}
export interface PedidoDeDeshacer {
  /** El traslado equivocado: repetirlo no lo deshace dos veces. */
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly motivo: MotivoDeTraslado;
}

export type ErrorDeEmpresa =
  | 'aun-puede-cambiar'
  | 'sin-empresa'
  | 'empresa-distinta'
  | 'empresa-archivada'
  | 'empresa-sin-credito'
  | 'cupo-excedido'
  | 'nada-por-pasar'
  | 'traslado-pagado'
  | 'deshacer-traslado';

/** Lo de esa cuenta que hoy debe una empresa: lo que falte después va a la misma. */
export const vigenteDe = ({ traslados }: Traslados, cuenta: number | null): Traslado | undefined =>
  traslados.find((t) => t.cuenta === cuenta && !t.deshecho);

/**
 * Lo pasado suma lo que dice la cuenta. Son dos lecturas: si no coinciden, una es más vieja, y con ella no se decide si algo
 * quedó ni a quién se le cobra.
 */
export const cuadra = ({ traslados }: Traslados, trasladado: Dinero): boolean =>
  traslados
    .filter((t) => !t.deshecho)
    .reduce((suma, { monto }) => suma.sumar(monto), Dinero.cero())
    .esIgualA(trasladado);

/** A quién se le pasa esa cuenta; null: hay que elegirla. */
export const quienPaga = (traslados: Traslados, cuenta: number | null): EmpresaQuePaga | null => {
  if (traslados.empresa) return traslados.empresa;
  const { companiaId, razonSocial } = vigenteDe(traslados, cuenta) ?? {};
  return companiaId === undefined || razonSocial === undefined
    ? null
    : { companiaId, razonSocial, nit: null };
};

/** Con otra empresa quedó un intento anterior, y no este. Si no se ve cuál es, no se puede comparar. */
export const pasadoEn = (
  { traslados }: Traslados,
  { movimientoId, cuenta, companiaId }: PedidoDeTraslado,
): boolean =>
  traslados.some(
    (t) =>
      t.id === movimientoId &&
      t.cuenta === cuenta &&
      (companiaId === null || t.companiaId === null || t.companiaId === companiaId),
  );
/** Con otro motivo lo deshizo otra persona, y no este pedido. */
export const deshechoEn = (
  { traslados }: Traslados,
  { movimientoId, motivo }: PedidoDeDeshacer,
): boolean => traslados.some((t) => t.id === movimientoId && t.deshecho?.motivo === motivo);

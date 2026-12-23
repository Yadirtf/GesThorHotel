import { Dinero, type Fecha, type Resultado } from '@gesthor/dominio';

export const MEDIOS = ['efectivo', 'tarjeta', 'nequi', 'transferencia'] as const;
export type Medio = (typeof MEDIOS)[number];

/** Por qué se anula. El último es solo de un pago. */
export const MOTIVOS = [
  'valor-equivocado',
  'repetido',
  'otra-cuenta',
  'no-recibido',
  'medio-equivocado',
] as const;
export type MotivoAnulacion = (typeof MOTIVOS)[number];

export interface NocheCobrada {
  readonly fecha: Fecha;
  readonly precio: Dinero;
}

export interface Movimiento {
  readonly id: string;
  readonly tipo: 'consumo' | 'pago';
  readonly monto: Dinero;
  /** Solo en un consumo. */
  readonly concepto: string | null;
  /** Solo en un pago. */
  readonly medio: Medio | null;
  readonly registradoEn: Date;
  /** Sigue a la vista, pero no suma (#87). */
  readonly anulado: { readonly motivo: MotivoAnulacion; readonly registradoEn: Date } | null;
}

/** La cuenta de una reserva (#86). Las sumas las hace la API. */
export interface Folio {
  /** Vacío si se canceló. */
  readonly noches: readonly NocheCobrada[];
  /** Lo que se cobra por cancelar o no llegar; null: sigue en pie. */
  readonly penalidad: Dinero | null;
  /** Del más antiguo al más nuevo. */
  readonly movimientos: readonly Movimiento[];
  readonly alojamiento: Dinero;
  readonly consumos: Dinero;
  readonly pagos: Dinero;
  /** Lo que falta por pagar. Negativo: a favor del huésped. */
  readonly saldo: Dinero;
  readonly admiteConsumos: boolean;
}

export const cargosDe = ({ alojamiento, penalidad, consumos }: Folio): Dinero =>
  alojamiento.sumar(penalidad ?? Dinero.cero()).sumar(consumos);

/** Cuánto faltaría si ese renglón no contara. */
export const saldoSin = ({ saldo }: Folio, { tipo, monto }: Movimiento): Dinero =>
  tipo === 'consumo' ? saldo.restar(monto) : saldo.sumar(monto);

/** La API solo deja anularlo a quien puede anular pagos. */
export const pideAutorizacion = (folio: Folio, movimiento: Movimiento): boolean =>
  movimiento.tipo === 'consumo' &&
  (!folio.admiteConsumos || saldoSin(folio, movimiento).esNegativo());

export const debe = ({ saldo }: Folio): boolean => !saldo.esCero() && !saldo.esNegativo();

/** Se canceló sin cobro y nadie anotó nada. */
export const sinCuenta = ({ penalidad, movimientos }: Folio): boolean =>
  penalidad?.esCero() === true && movimientos.length === 0;

export interface PedidoDeConsumo {
  /** Lo genera la app: repetirlo no cobra dos veces. */
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly concepto: string;
  readonly monto: Dinero;
}
export interface PedidoDePago {
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly medio: Medio;
  readonly monto: Dinero;
  /** Lo que faltaba en la pantalla: si ya no es eso, no se guarda. */
  readonly saldoVisto: Dinero;
}

export interface PedidoDeAnulacion {
  /** El renglón equivocado: repetirlo no lo anula dos veces. */
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly tipo: Movimiento['tipo'];
  readonly motivo: MotivoAnulacion;
}

export type ErrorVer =
  'no-encontrada' | 'sin-permiso' | 'muy-seguido' | 'sin-conexion' | 'inesperado';

/** «sin-conexion» e «inesperado»: no se sabe si quedó. Los demás los decidió la API y no anotó nada. */
export type ErrorAnotar =
  | ErrorVer
  | 'saldo-cambio'
  | 'pago-mayor'
  | 'no-admite-consumos'
  | 'id-en-uso'
  | 'llena'
  | 'ya-anulado'
  | 'pide-autorizacion'
  | 'pide-contrasena'
  | 'datos';

export type RespuestaVer = Promise<Resultado<Folio, ErrorVer>>;
export type RespuestaAnotar = Promise<Resultado<Folio, ErrorAnotar>>;

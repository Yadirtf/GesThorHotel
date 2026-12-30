import { Dinero, type Fecha, type Resultado } from '@gesthor/dominio';

import type { Medio } from '@/compartido/dominio/medios-pago';

import type { Cierre, ErrorDeSalida } from './salida';
import type { ErrorDeEmpresa } from './traslado';
import {
  type CuentaDelFolio,
  type Porcentajes,
  quedanAFavor,
  saldosSin,
  type Subcuenta,
} from './cuentas';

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
  /** Una devolución (#236) es dinero que salió: su valor también es positivo. */
  readonly tipo: 'consumo' | 'pago' | 'devolucion';
  readonly monto: Dinero;
  /** Solo en un consumo. */
  readonly concepto: string | null;
  /** Solo en un pago o una devolución. */
  readonly medio: Medio | null;
  /** La que pagó o a la que se le devolvió. */
  readonly cuenta: number | null;
  /** Quién lo paga. Solo en un consumo. */
  readonly porcentajes: Porcentajes | null;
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
  /** Menos lo devuelto. */
  readonly pagos: Dinero;
  /** Lo que ahora debe la empresa y no el huésped (#101). */
  readonly trasladado: Dinero;
  /** Lo que falta por pagar. Negativo: a favor del huésped. */
  readonly saldo: Dinero;
  readonly admiteConsumos: boolean;
  /** Una sola si no se ha dividido. Sus saldos suman el saldo. */
  readonly cuentas: readonly CuentaDelFolio[];
  readonly repartoHospedaje: Porcentajes;
  readonly versionReparto: number;
  /** Cambia con las fechas o la habitación: se manda al irse antes. */
  readonly version: number;
  /** El primer día en que puede hacer el check-out; con PIN, solo el de su salida. */
  readonly saleDesde: Fecha;
  /** Hasta qué día pagaría si se fuera hoy; null: no se le quitaría ninguna noche. */
  readonly siSeVaHoy: Fecha | null;
  /** null: no se ha hecho el check-out. */
  readonly cierre: Cierre | null;
}

export const cargosDe = ({ alojamiento, penalidad, consumos }: Folio): Dinero =>
  alojamiento.sumar(penalidad ?? Dinero.cero()).sumar(consumos);

/** La API solo deja anularlo a quien puede anular pagos. */
export const pideAutorizacion = (folio: Folio, movimiento: Movimiento): boolean =>
  movimiento.tipo === 'consumo' &&
  (!folio.admiteConsumos || quedanAFavor(folio, saldosSin(folio, movimiento)).length > 0);

const porPagar = ({ saldo }: Subcuenta): boolean => !saldo.esCero() && !saldo.esNegativo();
/** Las cuentas a las que les falta algo. Lo que otra tenga a favor no les ayuda. */
export const lasQueDeben = ({ cuentas }: Pick<Folio, 'cuentas'>): readonly Subcuenta[] =>
  cuentas.filter(porPagar);
export const debe = (folio: Pick<Folio, 'cuentas'>): boolean => lasQueDeben(folio).length > 0;

/** Las cuentas con más pagado que cargado: a ellas se les puede devolver. */
export const conSaldoAFavor = ({ cuentas }: Pick<Folio, 'cuentas'>): readonly Subcuenta[] =>
  cuentas.filter(({ saldo }) => saldo.esNegativo());
/** Desde el día de entrada, o si otra cuenta debe, la API solo deja devolver a quien puede anular pagos. */
export const devolverPideAutorizacion = (folio: Folio, entrada: Fecha, hoy: Fecha): boolean =>
  hoy >= entrada || debe(folio);
export const devueltoDe = ({ movimientos }: Folio): Dinero =>
  movimientos
    .filter((m) => m.tipo === 'devolucion' && !m.anulado)
    .reduce((suma, { monto }) => suma.sumar(monto), Dinero.cero());

/** Se canceló sin cobro y nadie anotó nada. */
export const sinCuenta = ({ penalidad, movimientos, trasladado }: Folio): boolean =>
  penalidad?.esCero() === true && movimientos.length === 0 && trasladado.esCero();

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
  /** La que paga: la 1 si la reserva no se dividió. */
  readonly cuenta: number;
  /** Lo que le faltaba en la pantalla: si ya no es eso, no se guarda. */
  readonly saldoVisto: Dinero;
}

export interface PedidoDeDevolucion {
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly medio: Medio;
  readonly monto: Dinero;
  readonly cuenta: number;
  /** Lo que esa cuenta tenía a favor en la pantalla: si ya no es eso, no se guarda. */
  readonly aFavorVisto: Dinero;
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
  | ErrorDeEmpresa
  | ErrorDeSalida
  | 'saldo-cambio'
  | 'pago-mayor'
  | 'a-favor-cambio'
  | 'devolucion-mayor'
  | 'no-admite-consumos'
  | 'id-en-uso'
  | 'llena'
  | 'ya-anulado'
  | 'reparto-tope'
  | 'reparto-cambio'
  | 'reparto-a-favor'
  | 'pide-autorizacion'
  | 'pide-contrasena'
  | 'caja-cerrada'
  | 'anular-propio'
  | 'datos';

export type RespuestaVer = Promise<Resultado<Folio, ErrorVer>>;
export type RespuestaAnotar = Promise<Resultado<Folio, ErrorAnotar>>;

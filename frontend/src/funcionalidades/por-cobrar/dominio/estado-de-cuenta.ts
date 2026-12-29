import type { Dinero, Fecha } from '@gesthor/dominio';

import type { Medio } from '@/compartido/dominio/medios-pago';

export interface EmpresaQueDebe {
  readonly companiaId: string;
  readonly razonSocial: string;
  /** Cero: ya pagó todo. */
  readonly saldo: Dinero;
}
/** De la que más debe a la que menos; al final, las que quedaron en cero. */
export interface LoQueDeben {
  readonly empresas: readonly EmpresaQueDebe[];
  readonly hayMas: boolean;
}

/** Los impuestos que una empresa descuenta de lo que paga. */
export const RETENCIONES = ['retefuente', 'reteica', 'reteiva'] as const;
export type Retencion = (typeof RETENCIONES)[number];

/** Por qué se deshizo una cuenta que se le pasó. */
export const MOTIVOS_DE_CUENTA = [
  'empresa-equivocada',
  'cambio-la-cuenta',
  'empresa-no-acepta',
] as const;
const DE_TODOS = ['valor-equivocado', 'repetido', 'empresa-equivocada', 'no-recibido'] as const;
export const MOTIVOS = {
  pago: [...DE_TODOS, 'medio-equivocado'],
  retencion: [...DE_TODOS, 'impuesto-equivocado'],
} as const;
export type MotivoDeCuenta = (typeof MOTIVOS_DE_CUENTA)[number];
export type MotivoDePago = (typeof MOTIVOS)[keyof typeof MOTIVOS][number];

interface Anotado<M> {
  readonly id: string;
  readonly sedeId: string;
  readonly monto: Dinero;
  readonly registradoEn: Date;
  /** null: ya no se sabe. */
  readonly porQuien: string | null;
  readonly deshecho: {
    readonly en: Date;
    readonly porQuien: string | null;
    readonly motivo: M;
  } | null;
}
/** Una cuenta que se le pasó: sube lo que debe. */
export interface CuentaPasada extends Anotado<MotivoDeCuenta> {
  readonly clase: 'cuenta';
  readonly reservaId: string;
  readonly numero: number;
  readonly cuenta: number;
  readonly entrada: Fecha;
  readonly salida: Fecha;
}
/** Dinero que entregó o un impuesto que retuvo: baja lo que debe. */
export type LoPagado = Anotado<MotivoDePago> &
  (
    | { readonly clase: 'pago'; readonly medio: Medio; readonly enTuCaja: boolean }
    | { readonly clase: 'retencion'; readonly retencion: Retencion }
  );
export type Renglon = CuentaPasada | LoPagado;

export interface EstadoDeCuenta {
  readonly companiaId: string;
  readonly razonSocial: string;
  readonly nit: string;
  readonly archivada: boolean;
  /** null: paga al salir. */
  readonly credito: { readonly plazoDias: number; readonly cupo: Dinero | null } | null;
  /** En las sedes donde quien mira ve las cuentas. */
  readonly saldo: Dinero;
  /** Lo más que puede pagar en la sede donde se está. */
  readonly saldoEnSede: Dinero;
  readonly enOtrasSedes: Dinero;
  /** Del más nuevo al más antiguo, y sin quién se alojó. */
  readonly renglones: readonly Renglon[];
  readonly siguiente: string | null;
}

/** Cuánto se le puede fiar todavía. Negativo: se pasó. null: no tiene tope. */
export const leQueda = ({ credito, saldo, enOtrasSedes }: EstadoDeCuenta): Dinero | null =>
  credito?.cupo?.restar(saldo).restar(enOtrasSedes) ?? null;

export type ErrorVer =
  'no-encontrada' | 'sin-permiso' | 'muy-seguido' | 'sin-conexion' | 'inesperado';

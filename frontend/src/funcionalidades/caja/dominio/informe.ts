import type { Dinero } from '@gesthor/dominio';

import type { Medio } from '@/compartido/dominio/medios-pago';
import type { Retencion } from '@/compartido/dominio/retenciones';

import type { TurnoCerrado } from './caja';

/** null: ya no se puede nombrar, o no se sabe quién fue. */
export type Persona = { readonly miembroId: string; readonly nombre: string } | null;

/** Lo que pasó con una forma de pago. No se suman entre sí: lo que falta en una no lo tapa otra. */
export interface Recaudo {
  readonly medio: Medio;
  readonly cobradoHuespedes: Dinero;
  readonly cobradoEmpresas: Dinero;
  readonly devuelto: Dinero;
  /** En contra si se anuló un pago; a favor si se anuló una devolución. */
  readonly anulado: Dinero;
  /** Sin la base. */
  readonly neto: Dinero;
  readonly faltante: Dinero;
  readonly sobrante: Dinero;
}

export interface RetencionDeEmpresa {
  readonly empresa: {
    readonly companiaId: string;
    readonly nit: string | null;
    readonly razonSocial: string;
  };
  readonly retencion: Retencion;
  readonly persona: Persona;
  /** También las anuladas. */
  readonly cuantas: number;
  readonly vigente: Dinero;
  readonly anulado: Dinero;
}

/** De las cajas ya cerradas en esos días. */
export interface InformeCaja {
  /** Siguen abiertas, también de antes: no suman, y no se dice cuánto tienen. */
  readonly abiertas: { readonly cuantas: number; readonly desde: Date | null };
  readonly medios: readonly Recaudo[];
  readonly personas: readonly {
    readonly persona: Persona;
    readonly turnos: number;
    readonly medios: readonly Recaudo[];
  }[];
  readonly retenciones: readonly RetencionDeEmpresa[];
  readonly hayMasRetenciones: boolean;
  /** Cambian el informe de aquellos días, no este. */
  readonly anuladoDeAntes: readonly { readonly persona: Persona; readonly cuantas: number }[];
}

export interface CajaDelInforme {
  readonly turno: TurnoCerrado;
  /** De reservas en las que esa misma persona tenía un pago en pie. */
  readonly devolucionesDeQuienCobro: number;
  readonly anulaciones: number;
}
export interface PaginaCajas {
  readonly cajas: readonly CajaDelInforme[];
  readonly siguiente: string | null;
}

export const MOTIVOS_ANULACION = [
  'valor-equivocado',
  'repetido',
  'otra-cuenta',
  'empresa-equivocada',
  'no-recibido',
  'medio-equivocado',
] as const;
export type MotivoAnulacion = (typeof MOTIVOS_ANULACION)[number];

interface Suceso {
  readonly id: string;
  readonly medio: Medio;
  readonly monto: Dinero;
  readonly registradaEn: Date;
}
export interface DevolucionDeCaja extends Suceso {
  readonly reserva: number;
  readonly deQuienCobro: boolean;
  readonly anulada: boolean;
}
export interface AnulacionDeCaja extends Suceso {
  readonly clase: 'pago' | 'devolucion' | 'pago-empresa';
  readonly reserva: number | null;
  readonly empresa: string | null;
  readonly motivo: MotivoAnulacion;
  readonly persona: Persona;
}
export interface DetalleDeCaja {
  readonly turno: TurnoCerrado;
  readonly medios: readonly Recaudo[];
  readonly devoluciones: readonly DevolucionDeCaja[];
  readonly hayMasDevoluciones: boolean;
  readonly anulaciones: readonly AnulacionDeCaja[];
  readonly hayMasAnulaciones: boolean;
}

export const huboMovimiento = (r: Recaudo): boolean =>
  [r.cobradoHuespedes, r.cobradoEmpresas, r.devuelto, r.anulado, r.faltante, r.sobrante].some(
    (valor) => !valor.esCero(),
  );

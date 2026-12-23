import { type Dinero, type Resultado, exito, fallo } from '@gesthor/dominio';
import { type ErrorCobro, errorCobro } from './errores-cobro';
import type { EstadoOrden, EstadoPago, ModoPago } from './pago';

export interface SedeDeOrden {
  readonly habitaciones: number;
  /** Lo que se suma al plan, sin lo que ya trae. */
  readonly modulos: readonly string[];
}

/** Lo que se contrata, con el precio que calculó el núcleo. No cambia después de crearse. */
export interface OrdenNueva {
  readonly ordenId: string;
  readonly ofertaNumero: number;
  readonly planId: string;
  readonly catalogoVersion: string;
  readonly sedes: readonly SedeDeOrden[];
  readonly subtotal: Dinero;
  readonly iva: Dinero;
}

export interface Pago {
  readonly referencia: string;
  readonly modo: ModoPago;
  readonly estado: EstadoPago;
  readonly transaccionId: string | null;
  readonly venceEn: Date;
}

export interface Orden extends OrdenNueva {
  readonly planNombre: string;
  readonly total: Dinero;
  readonly estado: EstadoOrden;
  /** Del más nuevo al más viejo. */
  readonly pagos: readonly Pago[];
}

/** El mismo pedido repetido: el orden de los módulos no importa. */
export const esLaMisma = (a: OrdenNueva, b: OrdenNueva): boolean => huella(a) === huella(b);
const huella = ({ ofertaNumero, planId, sedes }: OrdenNueva): string =>
  JSON.stringify([
    ofertaNumero,
    planId,
    sedes.map((s) => [s.habitaciones, [...s.modulos].sort()] as const),
  ]);

const MINUTO = 60_000;
export const VIGENCIA_PAGO = 30 * MINUTO;

/** Lo que se vende hoy: con esto se decide si la orden todavía vale lo que dice. */
export interface VentaVigente {
  readonly ofertaNumero: number;
  readonly catalogoVersion: string;
}

/** El que dice cómo va la orden: el aprobado, el que está en proceso o el último. */
export const pagoQueManda = ({ pagos }: Orden): Pago | undefined =>
  pagos.find((p) => p.estado === 'aprobado') ??
  pagos.find((p) => p.estado === 'pendiente') ??
  pagos[0];

/**
 * El pago que se puede usar para esta orden, o null si hay que abrir uno (#75). No se abre otro mientras uno esté en
 * proceso o el enlace anterior todavía sirva: así no se cobra dos veces por abrir dos pestañas.
 */
export function pagoParaUsar(
  orden: Orden,
  vigente: VentaVigente | null,
  ahora: Date,
): Resultado<Pago | null, ErrorCobro> {
  if (orden.estado !== 'pendiente') return fallo(errorCobro('orden.cerrada'));
  if (orden.pagos.some((p) => p.estado === 'pendiente')) {
    return fallo(errorCobro('pago.en_proceso'));
  }
  const ultimo = orden.pagos[0];
  if (ultimo?.estado === 'creado' && ultimo.venceEn > ahora) {
    return exito(ultimo);
  }
  const alDia =
    vigente?.ofertaNumero === orden.ofertaNumero &&
    vigente.catalogoVersion === orden.catalogoVersion;
  return alDia ? exito(null) : fallo(errorCobro('orden.oferta_cambio'));
}

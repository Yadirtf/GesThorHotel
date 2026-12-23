import { type Dinero, type Resultado, exito, fallo } from '@gesthor/dominio';
import { type ErrorCobro, errorCobro } from './errores-cobro';
import type { EstadoOrden, EstadoPago, ModoPago } from './pago';
import type { Vigencia } from './vigencia';

export interface SedeDeOrden {
  /** null: orden de antes de #82, que ya no se puede pagar. */
  readonly sedeId: string | null;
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
  /** Los que el plan ya trae, en la oferta que se contrató. */
  readonly modulosDelPlan: readonly string[];
  readonly total: Dinero;
  readonly estado: EstadoOrden;
  /** null: no activó nada, porque no se ha pagado, fue una prueba o el hotel ya tenía un plan. */
  readonly vigencia: Vigencia | null;
  /** Del más nuevo al más viejo. */
  readonly pagos: readonly Pago[];
}

/** El mismo pedido repetido: el orden de los módulos no importa. */
export const esLaMisma = (a: OrdenNueva, b: OrdenNueva): boolean => huella(a) === huella(b);
const huella = ({ ofertaNumero, planId, sedes }: OrdenNueva): string =>
  JSON.stringify([
    ofertaNumero,
    planId,
    sedes.map((s) => [s.sedeId, s.habitaciones, [...s.modulos].sort()] as const),
  ]);

/** Se paga por todas las sedes activas del hotel, cada una una vez. */
export function cubreSedes(sedes: readonly SedeDeOrden[], activas: readonly string[]): boolean {
  const pedidas = new Set(sedes.map((s) => s.sedeId));
  return sedes.length === activas.length && activas.every((id) => pedidas.has(id));
}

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
  modo: ModoPago,
  ahora: Date,
): Resultado<Pago | null, ErrorCobro> {
  if (orden.estado !== 'pendiente') return fallo(errorCobro('orden.cerrada'));
  // Lo que quedó abierto con las llaves de prueba no cuenta al pasar a las reales.
  const pagos = orden.pagos.filter((p) => p.modo === modo);
  if (pagos.some((p) => p.estado === 'pendiente')) {
    return fallo(errorCobro('pago.en_proceso'));
  }
  const ultimo = pagos[0];
  if (ultimo?.estado === 'creado' && ultimo.venceEn > ahora) {
    return exito(ultimo);
  }
  const alDia =
    vigente?.ofertaNumero === orden.ofertaNumero &&
    vigente.catalogoVersion === orden.catalogoVersion;
  return alDia ? exito(null) : fallo(errorCobro('orden.oferta_cambio'));
}

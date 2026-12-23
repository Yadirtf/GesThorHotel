import type { CodigoModulo } from '@gesthor/catalogo';
import { MS_DIA, type Movimiento, type OrigenDerecho } from './movimiento';
import { type EstadoDerecho, estadoEn, tramosDe, unir } from './vigencia';

/** Hasta cuándo llega, sin huecos, lo que una sede tiene de un módulo; o cuándo terminó. */
export interface Cobertura {
  readonly estado: Exclude<EstadoDerecho, 'sin-contratar'>;
  /** null: no vence. */
  readonly venceEn: Date | null;
  /** Por qué se otorgó lo que llega hasta ese día. Si algo se paga hasta entonces, cuenta como pagado. */
  readonly origen: OrigenDerecho;
}

/** null: nunca lo ha tenido (o solo más adelante). */
export function coberturaDe(
  movimientos: readonly Movimiento[],
  modulo: CodigoModulo,
  ahora: Date,
): Cobertura | null {
  const porOrigen = tramosDe(movimientos, modulo);
  const estado = estadoEn(unir(porOrigen), ahora);
  if (estado === 'sin-contratar') return null;
  const tramos = [...porOrigen]
    .flatMap(([origen, suyos]) => suyos.map((t) => ({ ...t, origen })))
    .sort((a, b) => a.desde - b.desde);
  let fin = ahora.getTime();
  if (estado === 'activo') {
    // Lo que sigue pegado lo continúa: una suscripción que arranca al terminar la prueba.
    for (const t of tramos) if (t.desde <= fin) fin = Math.max(fin, t.hasta);
  } else {
    fin = Math.max(...tramos.filter((t) => t.desde <= fin).map((t) => t.hasta));
  }
  const ultimos = new Set(tramos.filter((t) => t.hasta === fin).map((t) => t.origen));
  const origen = (['suscripcion', 'regalo', 'prueba'] as const).find((o) => ultimos.has(o));
  return {
    estado,
    venceEn: fin === Infinity ? null : new Date(fin),
    origen: origen ?? 'suscripcion',
  };
}

const DIAS_ANTES = 7;
const DIAS_DESPUES = 15;

/** Si al hotel hay que decirle que una prueba o un regalo termina, o que ya terminó (#74). Lo pagado no va aquí. */
export function avisoDe(
  { venceEn, origen }: Cobertura,
  ahora: Date,
): 'por-vencer' | 'vencido' | null {
  if (venceEn === null || origen === 'suscripcion') return null;
  const falta = venceEn.getTime() - ahora.getTime();
  if (falta > 0) return falta <= DIAS_ANTES * MS_DIA ? 'por-vencer' : null;
  return -falta < DIAS_DESPUES * MS_DIA ? 'vencido' : null;
}

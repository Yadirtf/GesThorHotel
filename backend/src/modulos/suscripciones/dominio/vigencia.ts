import type { CodigoModulo } from '@gesthor/catalogo';
import type { Movimiento, OrigenDerecho } from './movimiento';

/** `solo-lectura`: lo tuvo y ya no; ve y exporta lo suyo, pero no lo cambia. */
export type EstadoDerecho = 'activo' | 'solo-lectura' | 'sin-contratar';

/** Tramo `[desde, hasta)` en milisegundos; Infinity si no vence. */
export interface Tramo {
  readonly desde: number;
  readonly hasta: number;
}

/** Con el pago que lo encendió, si fue uno. */
interface TramoDePago extends Tramo {
  readonly pagoRef: string | null;
}

export type TramosPorOrigen = ReadonlyMap<OrigenDerecho, readonly TramoDePago[]>;

/**
 * Lo que queda vigente de un módulo en una sede tras recorrer sus movimientos en orden de registro. Se guardan
 * tramos y no un solo vencimiento: pagar enero y luego marzo no regala febrero. Otorgar agrega un tramo, así que
 * nunca acorta otro; revocar corta los de su origen en ese instante, y otorgar después vuelve a abrir. Un corte con
 * `pagoRef` solo toca lo que encendió ese pago: su devolución puede registrarse antes o después de otro pago (#82).
 */
export function tramosDe(
  movimientos: readonly Movimiento[],
  modulo: CodigoModulo,
): TramosPorOrigen {
  const porOrigen = new Map<OrigenDerecho, readonly TramoDePago[]>();
  for (const m of movimientos) {
    if (m.modulo !== modulo) continue;
    const previos = porOrigen.get(m.origen) ?? [];
    const desde = m.desde.getTime();
    porOrigen.set(
      m.origen,
      m.tipo === 'otorgar'
        ? [...previos, { desde, hasta: m.venceEn?.getTime() ?? Infinity, pagoRef: m.pagoRef }]
        : previos.flatMap((t) => {
            if (m.pagoRef !== null && t.pagoRef !== m.pagoRef) return [t];
            return t.desde < desde ? [{ ...t, hasta: Math.min(t.hasta, desde) }] : [];
          }),
    );
  }
  return porOrigen;
}

export const unir = (tramos: TramosPorOrigen): readonly Tramo[] => [...tramos.values()].flat();

/** Estado en un instante: el vencimiento es exclusivo, y un derecho que aún no empieza no cuenta. */
export function estadoEn(tramos: readonly Tramo[], instante: Date): EstadoDerecho {
  const t = instante.getTime();
  if (tramos.some((tramo) => tramo.desde <= t && t < tramo.hasta)) return 'activo';
  return tramos.some((tramo) => tramo.desde <= t) ? 'solo-lectura' : 'sin-contratar';
}

/** Vigente ahora o con un tramo futuro: apagarlo tiene efecto. */
export const sigueVivo = (tramos: readonly Tramo[], instante: Date): boolean =>
  tramos.some((tramo) => tramo.hasta > instante.getTime());

/** Si los tramos, juntos, cubren todo el pedido sin dejar huecos. */
export function cubren(tramos: readonly Tramo[], pedido: Tramo): boolean {
  let cubierto = pedido.desde;
  for (const tramo of [...tramos].sort((a, b) => a.desde - b.desde)) {
    if (cubierto >= pedido.hasta || tramo.desde > cubierto) break;
    cubierto = Math.max(cubierto, tramo.hasta);
  }
  return cubierto >= pedido.hasta;
}

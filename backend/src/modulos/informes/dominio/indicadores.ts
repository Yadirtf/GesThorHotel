import { Dinero, dividirRedondeando } from '@gesthor/dominio';

/** Lo que se cuenta de uno o varios días. */
export interface Conteo {
  readonly habitaciones: number;
  readonly vendidas: number;
  readonly sinLlegada: number;
  readonly ingreso: Dinero;
}

export interface Indicadores extends Conteo {
  /** Por ciento de las habitaciones que se vendió, con un decimal: «83.3». null sin habitaciones. */
  readonly ocupacion: string | null;
  /** Tarifa promedio por noche vendida (ADR), en pesos enteros. null sin ventas. */
  readonly adr: Dinero | null;
  /** Ingreso por habitación disponible (RevPAR), en pesos enteros. null sin habitaciones. */
  readonly revpar: Dinero | null;
}

const NADA: Conteo = { habitaciones: 0, vendidas: 0, sinLlegada: 0, ingreso: Dinero.cero() };

/** Suma entre suma, nunca el promedio de los promedios: un día con pocas ventas no pesa como uno lleno. */
export const sumar = (dias: readonly Conteo[]): Conteo =>
  dias.reduce(
    (total, dia) => ({
      habitaciones: total.habitaciones + dia.habitaciones,
      vendidas: total.vendidas + dia.vendidas,
      sinLlegada: total.sinLlegada + dia.sinLlegada,
      ingreso: total.ingreso.sumar(dia.ingreso),
    }),
    NADA,
  );

export function conIndicadores(conteo: Conteo): Indicadores {
  const { habitaciones, vendidas, ingreso } = conteo;
  return {
    ...conteo,
    ocupacion: habitaciones === 0 ? null : porCiento(vendidas, habitaciones),
    adr: vendidas === 0 ? null : ingreso.promedioEnPesos(BigInt(vendidas)),
    revpar: habitaciones === 0 ? null : ingreso.promedioEnPesos(BigInt(habitaciones)),
  };
}

function porCiento(parte: number, de: number): string {
  const decimas = dividirRedondeando(BigInt(parte) * 1000n, BigInt(de), 'mitad-alejada-de-cero');
  return `${decimas / 10n}.${decimas % 10n}`;
}

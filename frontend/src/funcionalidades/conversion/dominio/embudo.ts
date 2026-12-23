/** Los escalones de quien arma su plan sin tener cuenta (#83), en orden. */
export const ESCALONES = [
  'armador-abierto',
  'armador-precio',
  'armador-cuenta',
  'cuenta-creada',
] as const;
export type PasoEscalon = (typeof ESCALONES)[number];
/** WhatsApp es otra salida: no es un escalón. */
export type Paso = PasoEscalon | 'armador-whatsapp';
export type Conversion = Readonly<Record<Paso, number>>;

export const PERIODOS = [7, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];

/** Con menos visitas, una sola persona cambia todo el resultado. */
export const MINIMO_VISITAS = 20;

export interface Escalon {
  readonly paso: PasoEscalon;
  readonly veces: number;
  /** Cuántos no llegaron desde el anterior. Negativo si aquí hay más; null en el primero. */
  readonly perdidos: number | null;
  /** De cada cien del anterior, cuántos no llegaron. null si no se puede decir. */
  readonly porcentaje: number | null;
}

export interface Embudo {
  readonly escalones: readonly Escalon[];
  readonly pocas: boolean;
  /** Donde más se van, en cantidad de visitas. null si son pocas o nadie se fue. */
  readonly peor: PasoEscalon | null;
}

export function armarEmbudo(conversion: Conversion): Embudo {
  const escalones = ESCALONES.map((paso, i): Escalon => {
    const veces = conversion[paso];
    const anterior = ESCALONES[i - 1];
    if (anterior === undefined) return { paso, veces, perdidos: null, porcentaje: null };
    const antes = conversion[anterior];
    const perdidos = antes - veces;
    const porcentaje = perdidos > 0 ? Math.round((perdidos / antes) * 100) : null;
    return { paso, veces, perdidos, porcentaje };
  });
  const pocas = conversion['armador-abierto'] < MINIMO_VISITAS;
  let mayor = 0;
  let peor: PasoEscalon | null = null;
  for (const { paso, perdidos } of pocas ? [] : escalones) {
    if ((perdidos ?? 0) <= mayor) continue;
    mayor = perdidos ?? 0;
    peor = paso;
  }
  return { escalones, pocas, peor };
}

export const sinVisitas = (conversion: Conversion): boolean =>
  Object.values(conversion).every((veces) => veces === 0);

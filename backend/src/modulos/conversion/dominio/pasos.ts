/**
 * Los pasos de quien arma su plan sin tener cuenta (#83, ADR-0022), en orden. Los mismos de la migración 0036. WhatsApp
 * es otra salida, no un escalón.
 */
export const PASOS = [
  'armador-abierto',
  'armador-precio',
  'armador-cuenta',
  'armador-whatsapp',
  'cuenta-creada',
] as const;
export type Paso = (typeof PASOS)[number];

/** Días que se pueden mirar, contando hoy. Los mismos de la migración 0036. */
export const PERIODOS = [7, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];

export type Conversion = Readonly<Record<Paso, number>>;

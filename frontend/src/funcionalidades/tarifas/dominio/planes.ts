import { Dinero, porcentajeDePuntos } from '@gesthor/dominio';

/** Cómo cambia un plan la noche. Al menos uno de los dos no es null. */
export interface AjustesPlan {
  /** Lo que suma cada persona por noche. */
  readonly suplemento: Dinero | null;
  /** Porcentaje entero que baja la noche. */
  readonly descuento: number | null;
}
/** Otra forma de cobrar la misma noche (#79): con desayuno, no reembolsable… */
export interface Plan extends AjustesPlan {
  readonly planId: string;
  readonly nombre: string;
  /** Quien cancela paga la penalidad desde que reserva. */
  readonly noReembolsable: boolean;
  /** Solo se le ofrece a las empresas que lo tengan puesto (#92). */
  readonly convenio: boolean;
}

/** Los mismos límites que aplica la API. */
export const MAYOR_DESCUENTO = 50;
export const MENOR_SUPLEMENTO = Dinero.dePesos(1_000n);
export const MAYOR_SUPLEMENTO = Dinero.dePesos(1_000_000n);
const NOCHE_MINIMA = Dinero.dePesos(1_000n);

export interface CuentaPlan {
  /** Lo que de verdad baja: el descuento nunca deja la noche por debajo del mínimo. */
  readonly baja: Dinero | null;
  /** Lo que suman todas las personas. */
  readonly sube: Dinero | null;
  readonly total: Dinero;
}

/** La cuenta de una noche con el plan, la misma que hace la API: primero el descuento y después las personas. */
export function cuentaConPlan(
  noche: Dinero,
  { suplemento, descuento }: AjustesPlan,
  personas: number,
): CuentaPlan {
  const base = conDescuento(noche, descuento);
  const sube = suplemento?.multiplicar(BigInt(personas)) ?? null;
  return {
    baja: descuento === null ? null : noche.restar(base),
    sube,
    total: sube ? base.sumar(sube) : base,
  };
}

function conDescuento(noche: Dinero, puntos: number | null): Dinero {
  if (puntos === null) return noche;
  const baja = noche.porcentaje(porcentajeDePuntos(BigInt(puntos))).redondearAPesos();
  const resto = noche.restar(baja);
  return resto.esMenorQue(NOCHE_MINIMA) ? NOCHE_MINIMA : resto;
}

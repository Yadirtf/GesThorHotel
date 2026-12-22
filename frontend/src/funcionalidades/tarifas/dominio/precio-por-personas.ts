import type { Dinero } from '@gesthor/dominio';

/** Cómo cambia el precio según cuántas personas entran (#194). Al menos uno de los dos no es null. */
export interface PorPersonas {
  /** Si entra una sola: siempre menos que el precio. */
  readonly una: Dinero | null;
  /** El precio cubre a `incluidas`; cada persona de más suma esto. Sin él, cubre a todas las que caben. */
  readonly adicional: { readonly incluidas: number; readonly precio: Dinero } | null;
}
export interface PrecioNoche {
  readonly precio: Dinero;
  /** null: fijo, entren cuantas entren. */
  readonly porPersonas: PorPersonas | null;
}
/** De `desde` a `hasta` personas se cobra lo mismo. */
export interface Tramo {
  readonly desde: number;
  readonly hasta: number;
  readonly precio: Dinero;
}

/** Lo que vale la noche si entran `personas`: la misma cuenta que hace la API. */
export function precioPara(personas: number, { precio, porPersonas }: PrecioNoche): Dinero {
  if (personas === 1 && porPersonas?.una) return porPersonas.una;
  const adicional = porPersonas?.adicional;
  if (!adicional || personas <= adicional.incluidas) return precio;
  return precio.sumar(adicional.precio.multiplicar(BigInt(personas - adicional.incluidas)));
}

/** Lo que se cobra de 1 persona hasta llenar la habitación, juntando los que valen igual. */
export function tramosDe(noche: PrecioNoche, capacidad: number): readonly Tramo[] {
  const tramos: Tramo[] = [];
  for (let n = 1; n <= capacidad; n += 1) {
    const precio = precioPara(n, noche);
    const ultimo = tramos.at(-1);
    if (ultimo?.precio.esIgualA(precio)) tramos[tramos.length - 1] = { ...ultimo, hasta: n };
    else tramos.push({ desde: n, hasta: n, precio });
  }
  return tramos;
}

/**
 * El mismo cobro dicho con los campos que tienen sentido en la capacidad de hoy: el tipo pudo achicarse después de
 * ponerle precio.
 */
export function ajustarACapacidad(noche: PrecioNoche, capacidad: number): PrecioNoche {
  const { porPersonas } = noche;
  if (!porPersonas) return noche;
  if (capacidad <= 2) {
    const [una, llena] = [precioPara(1, noche), precioPara(capacidad, noche)];
    return {
      precio: llena,
      porPersonas: una.esMenorQue(llena) ? { una, adicional: null } : null,
    };
  }
  const { una, adicional } = porPersonas;
  if (!adicional || adicional.incluidas < capacidad) return noche;
  return { precio: noche.precio, porPersonas: una ? { una, adicional: null } : null };
}

/** Hasta cuántas personas cubre el precio principal. */
export const personasCubiertas = ({ porPersonas }: PrecioNoche, capacidad: number): number =>
  porPersonas?.adicional?.incluidas ?? capacidad;

export function mismoPrecio(a: PrecioNoche | null, b: PrecioNoche | null): boolean {
  if (!a || !b) return a === b;
  const [x, y] = [a.porPersonas, b.porPersonas];
  return (
    a.precio.esIgualA(b.precio) &&
    mismoMonto(x?.una, y?.una) &&
    x?.adicional?.incluidas === y?.adicional?.incluidas &&
    mismoMonto(x?.adicional?.precio, y?.adicional?.precio)
  );
}

const mismoMonto = (a: Dinero | null | undefined, b: Dinero | null | undefined): boolean =>
  a && b ? a.esIgualA(b) : !a && !b;

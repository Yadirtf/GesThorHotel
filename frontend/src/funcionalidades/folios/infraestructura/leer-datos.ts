import { Dinero, type Fecha, leerFecha } from '@gesthor/dominio';

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otra cuenta. */
export class DatoIlegible extends Error {}

export function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}

export function fecha(texto: string): Fecha {
  const leida = leerFecha(texto);
  if (!leida) throw new DatoIlegible();
  return leida;
}

export function instante(texto: string): Date {
  const leido = new Date(texto);
  if (Number.isNaN(leido.getTime())) throw new DatoIlegible();
  return leido;
}

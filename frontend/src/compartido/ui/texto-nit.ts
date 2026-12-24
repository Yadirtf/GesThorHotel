import { Nit } from '@gesthor/dominio';

/** «NIT 900.373.913-4». */
export const textoNit = (nit: string): string => {
  const leido = Nit.deTexto(nit);
  return `NIT ${leido.ok ? leido.valor.aTextoLegible() : nit}`;
};

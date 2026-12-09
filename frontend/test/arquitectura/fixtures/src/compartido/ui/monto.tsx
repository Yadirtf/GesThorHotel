// Válido: la UI compartida puede formatear con el dominio compartido del workspace.
import { type Dinero, formatearDinero } from '@gesthor/dominio';

export function Monto({ dinero }: { readonly dinero: Dinero }) {
  return <span>{formatearDinero(dinero)}</span>;
}

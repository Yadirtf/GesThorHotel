import type { Dinero } from '@gesthor/dominio';

import { textoDeuda } from './textos-estado';

/** «Debe $ 1.250.000», para la ficha de una empresa. */
export const LineaDeDeuda = ({ saldo }: { readonly saldo: Dinero }) => (
  <span className={`tabular-nums ${saldo.esCero() ? '' : 'font-medium text-texto'}`}>
    {textoDeuda(saldo)}
  </span>
);

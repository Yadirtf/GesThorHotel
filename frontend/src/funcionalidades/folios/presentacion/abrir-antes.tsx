import { type AbrirCaja, SeccionAbrirCaja } from '@/funcionalidades/caja';

import type { Que } from './textos-intento';

/** Falta abrir la caja: la base es lo que había antes de que este dinero entrara o saliera. */
export const AbrirAntes = ({ caja, que }: { readonly caja: AbrirCaja; readonly que: Que }) => (
  <SeccionAbrirCaja
    abrir={caja}
    antesDe={que === 'devolucion' ? 'devolver este dinero' : 'recibir este pago'}
  />
);

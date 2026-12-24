import { type AbrirCaja, SeccionAbrirCaja } from '@/funcionalidades/caja';

import type { Que } from './textos-intento';

/** Falta abrir la caja: la base es lo que había antes de que este dinero entrara o saliera. */
export const AbrirAntes = ({ caja, que }: { readonly caja: AbrirCaja; readonly que: Que }) => (
  <SeccionAbrirCaja
    abrir={caja}
    {...(que === 'devolucion'
      ? {
          ayuda:
            'Cuenta el efectivo que había antes de devolver este dinero. Si no había nada, escribe 0.',
          pendiente: 'La devolución aún no se ha registrado.',
        }
      : {
          ayuda: 'Cuenta el efectivo del cajón, sin incluir este pago. Si no hay nada, escribe 0.',
          pendiente: 'El pago aún no se ha registrado.',
        })}
  />
);

import type { ReactNode } from 'react';

import { DisposicionAcceso } from '@/compartido/ui/disposicion-acceso';

import { BENEFICIOS, LEMA } from './beneficios';

/** Marco de registro y entrar, con el panel de marca de GesThorHotel. */
export function Acceso({ children }: { readonly children: ReactNode }) {
  return (
    <DisposicionAcceso lema={LEMA} puntos={BENEFICIOS}>
      {children}
    </DisposicionAcceso>
  );
}

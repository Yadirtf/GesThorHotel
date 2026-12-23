import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import { useMiPlan } from './use-mi-plan';

type EnlacePago = (ordenId: string) => ReactNode;

export const PagoEnProceso = ({ children }: { readonly children: ReactNode }) => (
  <Aviso tono="info" titulo="Tienes un pago sin terminar o por confirmar">
    <p>Ábrelo para seguir o ver cómo va. No pagues otra vez hasta revisarlo.</p>
    <div className="mt-3">{children}</div>
  </Aviso>
);

/** En Inicio, para el dueño: el pago que dejó a medias (#82). Si no se pudo consultar, no estorba. */
export function AvisoPagoEnProceso({ enlace }: { readonly enlace: EnlacePago }) {
  const { data } = useMiPlan();
  if (!data?.ok || !data.valor.ordenEnProceso) return null;
  return <PagoEnProceso>{enlace(data.valor.ordenEnProceso.ordenId)}</PagoEnProceso>;
}

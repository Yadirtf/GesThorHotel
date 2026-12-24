import { Aviso } from '@/compartido/ui/aviso';

import type { MiCaja } from '../dominio/caja';
import { textoCuando } from './textos-caja';

/** Si otra persona no ha cerrado, el dinero de las dos se mezclaría en el mismo cajón. */
export function AvisoOtrasAbiertas({
  otras,
  ahora,
}: {
  readonly otras: MiCaja['otrasAbiertas'];
  readonly ahora: number;
}) {
  const [primera] = otras;
  if (!primera) return null;
  return (
    <Aviso
      tono="info"
      titulo={
        otras.length === 1
          ? `${primera.nombre ?? 'Otra persona'} tiene su caja abierta`
          : `Hay ${otras.length} cajas abiertas en esta sede`
      }
    >
      <p>
        {otras.length === 1 ? `Desde ${textoCuando(primera.abiertaEn, ahora)} ` : ''}Cada quien
        responde por su dinero. Si van a usar el mismo cajón, pídele que cierre la suya primero.
      </p>
    </Aviso>
  );
}

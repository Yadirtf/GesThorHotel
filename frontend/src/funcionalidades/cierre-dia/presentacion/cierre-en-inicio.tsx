import type { ReactNode } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { hoyEnElHotel } from '@/funcionalidades/reservas';

import { cuantosDias } from '../dominio/cierre';
import { useCierre } from './use-cierre';

/** En Inicio, solo a quien ya cierra: nadie está obligado a empezar. Si no se puede leer, no estorba. */
export function CierreEnInicio({
  sedeId,
  enlace,
}: {
  readonly sedeId: string;
  readonly enlace: (texto: string) => ReactNode;
}) {
  const { data } = useCierre(sedeId);
  if (!data?.porCerrar || !data.ultimoCerrado) return null;
  const n = cuantosDias(data.porCerrar);
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-texto-suave">
      {n === 1
        ? `Falta cerrar el ${textoDiaSemana(data.porCerrar.desde, hoyEnElHotel())}.`
        : `Faltan ${n} días por cerrar.`}
      <span className="-ml-1">{enlace(n === 1 ? 'Cerrar el día' : 'Cerrar los días')}</span>
    </p>
  );
}

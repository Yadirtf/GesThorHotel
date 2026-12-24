import { useState } from 'react';

import { BarraAviso } from '@/compartido/ui/barra-aviso';

import { useCasosCompanias } from './contexto-companias';
import { mensajeErrorCompanias } from './textos-companias';
import { useAccionCompanias } from './use-companias';

export interface HechoCompania {
  readonly texto: string;
  /** La que se acaba de archivar: se puede deshacer. */
  readonly archivada?: { readonly companiaId: string; readonly razonSocial: string };
}

/** Lo que se acaba de hacer; si fue archivar, con su «Deshacer». */
export function Hecho({ hecho }: { readonly hecho: HechoCompania | undefined }) {
  const casos = useCasosCompanias();
  const [cerrado, setCerrado] = useState(false);
  const deshacer = useAccionCompanias((companiaId: string) => casos.reactivar(companiaId));
  const r = deshacer.data;
  const archivada = hecho?.archivada;
  const texto = !hecho
    ? null
    : !r
      ? hecho.texto
      : r.ok
        ? `${archivada?.razonSocial ?? 'La empresa'} vuelve a estar activa`
        : `No se pudo deshacer. ${mensajeErrorCompanias(r.error).titulo}`;
  return (
    <BarraAviso
      texto={cerrado ? null : texto}
      tono={r && !r.ok ? 'peligro' : 'exito'}
      {...(archivada && !r?.ok
        ? {
            accion: {
              texto: r ? 'Reintentar' : 'Deshacer',
              alTocar: () => {
                if (!deshacer.isPending) deshacer.mutate(archivada.companiaId);
              },
            },
          }
        : {})}
      alCerrar={() => {
        setCerrado(true);
      }}
    />
  );
}

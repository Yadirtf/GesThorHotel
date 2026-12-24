import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import {
  fechasParaAgregar,
  type GrupoCompleto,
  GrupoSinCargar,
  nombreGrupo,
  useGrupo,
} from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from './enlace-boton';
import { VolverAlGrupo } from './enlaces-grupo';

interface GrupoListo {
  /** Dentro de una frase: «grupo de Luz Marina Pérez». */
  readonly nombre: string;
  /** Las suyas, sin los días que ya pasaron. */
  readonly existente: {
    readonly grupoId: string;
    readonly fechas: ReturnType<typeof fechasParaAgregar>;
    readonly companiaId: string | null;
  };
  readonly apartadas: GrupoCompleto['apartadas'];
  readonly enlaceVolver: ReactNode;
  readonly enlaceGrupo: ReactNode;
}

/** Lee el grupo al que se le va a agregar algo, y lo entrega cuando está. */
export function ConGrupo({
  sedeId,
  grupoId,
  children,
}: {
  readonly sedeId: string;
  readonly grupoId: string;
  readonly children: (grupo: GrupoListo) => ReactNode;
}) {
  const { data, isFetching, refetch } = useGrupo(sedeId, grupoId);
  // Si luego falla al volver a leerlo, lo que se está llenando sigue ahí.
  const [grupo, setGrupo] = useState<GrupoCompleto | null>(null);
  if (data?.ok && data.valor !== grupo) setGrupo(data.valor);
  const enlaceVolver = <VolverAlGrupo grupoId={grupoId} />;
  if (grupo) {
    return children({
      nombre: nombreGrupo(grupo).replace(/^G/, 'g'),
      existente: {
        ...{ grupoId, fechas: fechasParaAgregar(grupo) },
        companiaId: grupo.empresa?.companiaId ?? null,
      },
      apartadas: grupo.apartadas,
      enlaceVolver,
      enlaceGrupo: (
        <Link
          to="/reservas/grupos/$grupoId"
          params={{ grupoId }}
          className={clasesEnlaceSecundario}
        >
          Ver el grupo
        </Link>
      ),
    });
  }
  return (
    <>
      {enlaceVolver}
      {data?.ok === false ? (
        <GrupoSinCargar
          error={data.error}
          conPin={false}
          cargando={isFetching}
          alReintentar={() => void refetch()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando el grupo" />
      )}
    </>
  );
}

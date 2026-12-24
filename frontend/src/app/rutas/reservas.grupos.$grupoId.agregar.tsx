import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import type { AccesoListo } from '@/funcionalidades/acceso';
import {
  fechasParaAgregar,
  type GrupoCompleto,
  GrupoSinCargar,
  nombreGrupo,
  PaginaVenderGrupo,
  useGrupo,
} from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { VolverAlGrupo } from '../componentes/enlaces-grupo';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

/** Las fechas del grupo vienen puestas, sin los días que ya pasaron. */
function Agregar({
  sede,
  grupoId,
}: {
  readonly sede: AccesoListo['sede'];
  readonly grupoId: string;
}) {
  const navegar = useNavigate();
  const { data, isFetching, refetch } = useGrupo(sede.sedeId, grupoId);
  // Si luego falla al volver a leerlo, lo que se está llenando sigue ahí.
  const [grupo, setGrupo] = useState<GrupoCompleto | null>(null);
  if (data?.ok && data.valor !== grupo) setGrupo(data.valor);
  const enlaceGrupo = (
    <Link to="/reservas/grupos/$grupoId" params={{ grupoId }} className={clasesEnlaceSecundario}>
      Ver el grupo
    </Link>
  );
  const enlaceVolver = <VolverAlGrupo grupoId={grupoId} />;
  if (!grupo) {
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
  return (
    <PaginaVenderGrupo
      sede={sede}
      titulo={`Agregar al ${nombreGrupo(grupo).replace(/^G/, 'g')}`}
      existente={{ grupoId, fechas: fechasParaAgregar(grupo) }}
      enlaceVolver={enlaceVolver}
      enlaceGrupos={enlaceGrupo}
      enlaceGrupo={() => enlaceGrupo}
      enlaceHabitaciones={enlaceInventario(sede.permisos)}
      enlaceTarifas={enlacePrecios(sede.permisos)}
      enlaceUnaSola={null}
      enlaceContacto={null}
      claseEnlace={clasesEnlaceSecundario}
      alPendiente={NADA}
      alQuedar={() =>
        void navegar({ to: '/reservas/grupos/$grupoId', params: { grupoId }, replace: true })
      }
    />
  );
}
const NADA = () => undefined;

function RutaAgregar() {
  const { grupoId } = Route.useParams();
  return (
    <PantallaReservas volver={`/reservas/grupos/${grupoId}/agregar`} escribe conContrasena>
      {({ sede }) => <Agregar key={`${sede.sedeId}${grupoId}`} sede={sede} grupoId={grupoId} />}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/grupos/$grupoId/agregar')({
  component: RutaAgregar,
});

import { createFileRoute, useNavigate } from '@tanstack/react-router';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { PaginaApartar } from '@/funcionalidades/reservas';

import { ConGrupo } from '../componentes/con-grupo';
import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

const NADA = () => undefined;

function Apartar({
  sede,
  grupoId,
}: {
  readonly sede: AccesoListo['sede'];
  readonly grupoId: string;
}) {
  const navegar = useNavigate();
  return (
    <ConGrupo sedeId={sede.sedeId} grupoId={grupoId}>
      {({ nombre, existente, enlaceVolver, enlaceGrupo }) => (
        <PaginaApartar
          {...{ sede, existente, enlaceVolver }}
          titulo={`Apartar para el ${nombre}`}
          enlaceGrupos={enlaceGrupo}
          enlaceGrupo={() => enlaceGrupo}
          enlaceHabitaciones={enlaceInventario(sede.permisos)}
          enlaceTarifas={enlacePrecios(sede.permisos)}
          empresas={null}
          enlaceContacto={null}
          claseEnlace={clasesEnlaceSecundario}
          alPendiente={NADA}
          alQuedar={() =>
            void navegar({ to: '/reservas/grupos/$grupoId', params: { grupoId }, replace: true })
          }
        />
      )}
    </ConGrupo>
  );
}

function RutaApartar() {
  const { grupoId } = Route.useParams();
  return (
    <PantallaReservas volver={`/reservas/grupos/${grupoId}/apartar`} escribe conContrasena>
      {({ sede }) => <Apartar key={`${sede.sedeId}${grupoId}`} sede={sede} grupoId={grupoId} />}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/grupos/$grupoId/apartar')({
  component: RutaApartar,
});

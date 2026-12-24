import { createFileRoute, useNavigate } from '@tanstack/react-router';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { PaginaVenderGrupo } from '@/funcionalidades/reservas';

import { ConGrupo } from '../componentes/con-grupo';
import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceApartar } from '../componentes/enlaces-grupo';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

const NADA = () => undefined;

function Agregar({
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
        <PaginaVenderGrupo
          {...{ sede, existente, enlaceVolver }}
          titulo={`Agregar al ${nombre}`}
          enlaceGrupos={enlaceGrupo}
          enlaceGrupo={() => enlaceGrupo}
          enlaceHabitaciones={enlaceInventario(sede.permisos)}
          enlaceTarifas={enlacePrecios(sede.permisos)}
          enlaceApartar={(alTocar) => <EnlaceApartar grupoId={grupoId} alTocar={alTocar} />}
          empresas={null}
          enlaceUnaSola={null}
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

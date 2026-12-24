import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { type GrupoCompleto, PaginaVenderGrupo } from '@/funcionalidades/reservas';

import { ConGrupo } from '../componentes/con-grupo';
import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

const NADA = () => undefined;
type Lote = GrupoCompleto['apartadas'][number];

interface Cual {
  readonly sede: AccesoListo['sede'];
  readonly grupoId: string;
  readonly bloqueoId: string;
}

/** Al confirmarlas dejan de estar apartadas: lo que se está llenando sigue ahí hasta saber si quedó. */
function ConLote({
  bloqueoId,
  apartadas,
  siNoEsta,
  children,
}: Pick<Cual, 'bloqueoId'> & {
  readonly apartadas: readonly Lote[];
  readonly siNoEsta: ReactNode;
  readonly children: (lote: Lote) => ReactNode;
}) {
  const actual = apartadas.find((lote) => lote.bloqueoId === bloqueoId) ?? null;
  const [lote, setLote] = useState(actual);
  if (actual && actual !== lote) setLote(actual);
  return lote ? children(lote) : siNoEsta;
}

function Confirmar({ sede, grupoId, bloqueoId }: Cual) {
  const navegar = useNavigate();
  return (
    <ConGrupo sedeId={sede.sedeId} grupoId={grupoId}>
      {({ nombre, existente, apartadas, enlaceVolver, enlaceGrupo }) => (
        <ConLote
          {...{ bloqueoId, apartadas }}
          siNoEsta={
            <>
              {enlaceVolver}
              <EstadoVacio
                nivel={1}
                icono="equipo"
                titulo="Ya no están apartadas"
                descripcion="Se venció la fecha, o alguien las confirmó o las liberó."
                accion={enlaceGrupo}
              />
            </>
          }
        >
          {(lote) => (
            <PaginaVenderGrupo
              {...{ sede, enlaceVolver }}
              existente={{ ...existente, lote }}
              titulo={`Confirmar lo apartado del ${nombre}`}
              enlaceGrupos={enlaceGrupo}
              enlaceGrupo={() => enlaceGrupo}
              enlaceHabitaciones={enlaceInventario(sede.permisos)}
              enlaceTarifas={enlacePrecios(sede.permisos)}
              enlaceApartar={null}
              empresas={null}
              enlaceUnaSola={null}
              enlaceContacto={null}
              claseEnlace={clasesEnlaceSecundario}
              alPendiente={NADA}
              alQuedar={() =>
                void navegar({
                  to: '/reservas/grupos/$grupoId',
                  params: { grupoId },
                  replace: true,
                })
              }
            />
          )}
        </ConLote>
      )}
    </ConGrupo>
  );
}

function RutaConfirmar() {
  const { grupoId, bloqueoId } = Route.useParams();
  return (
    <PantallaReservas
      volver={`/reservas/grupos/${grupoId}/confirmar/${bloqueoId}`}
      escribe
      conContrasena
    >
      {({ sede }) => (
        <Confirmar key={`${sede.sedeId}${bloqueoId}`} {...{ sede, grupoId, bloqueoId }} />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/grupos/$grupoId/confirmar/$bloqueoId')({
  component: RutaConfirmar,
});

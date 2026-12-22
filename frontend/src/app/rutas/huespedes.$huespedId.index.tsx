import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { PaginaHuesped } from '@/funcionalidades/huespedes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import {
  enlaceContacto,
  EnlaceHuespedes,
  PantallaHuespedes,
} from '../navegacion/pantalla-huespedes';
import { destinoSeguro } from '../navegacion/volver';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer con la ficha. Nunca sus datos: el historial se queda en el equipo. */
    huespedHecho?: 'registrado' | 'corregido';
  }
}

const HECHO: Readonly<Record<string, string>> = {
  registrado: 'Guardamos la ficha',
  corregido: 'Guardamos los cambios',
};

function RutaHuesped() {
  const { huespedId } = Route.useParams();
  const enHistorial = useRouterState({ select: (s) => s.location.state.huespedHecho });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  // Se muestra una vez: al recargar o volver atrás ya no es noticia.
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({
      to: '/huespedes/$huespedId',
      params: { huespedId },
      replace: true,
      state: {},
      resetScroll: false,
    });
  }, [enHistorial, huespedId, navegar]);
  return (
    <PantallaHuespedes volver={destinoSeguro(`/huespedes/${huespedId}`)}>
      {(acceso) => (
        <PaginaHuesped
          key={huespedId}
          huespedId={huespedId}
          hecho={hecho && HECHO[hecho]}
          enlaceVolver={<EnlaceHuespedes />}
          enlaceCorregir={
            <Link
              to="/huespedes/$huespedId/corregir"
              params={{ huespedId }}
              className={clasesEnlaceSecundario}
            >
              Corregir datos
            </Link>
          }
          enlaceContacto={enlaceContacto(acceso)}
          claseEnlace={clasesEnlaceSecundario}
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/$huespedId/')({
  component: RutaHuesped,
});

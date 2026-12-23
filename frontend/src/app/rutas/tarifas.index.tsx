import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { type EnlacesPlanes, PaginaTarifas } from '@/funcionalidades/tarifas';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTarifas } from '../navegacion/pantalla-tarifas';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer con los precios. Va en el historial, nunca en la URL. */
    tarifasHecho?: string;
  }
}

const ENLACES_PLANES: EnlacesPlanes = {
  enlaceNuevoPlan: (
    <Link to="/tarifas/planes/nuevo" className={clasesEnlaceSecundario}>
      Crear un plan
    </Link>
  ),
  enlacePlan: ({ planId, nombre }) => (
    <Link
      to="/tarifas/planes/$planId"
      params={{ planId }}
      className={clasesEnlaceSecundario}
      aria-label={`Editar el plan ${nombre}`}
    >
      Editar
    </Link>
  ),
};

function RutaTarifas() {
  const enHistorial = useRouterState({ select: (s) => s.location.state.tarifasHecho });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  // Se muestra una vez: al recargar o volver atrás ya no es noticia.
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '/tarifas', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return (
    <PantallaTarifas volver="/tarifas">
      {({ sede }) => (
        <PaginaTarifas
          key={sede.sedeId}
          sede={sede}
          hecho={typeof hecho === 'string' && hecho.length <= 200 ? hecho : undefined}
          enlacePrecios={(texto, principal) => (
            <Link
              to="/tarifas/precios"
              className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
            >
              {texto}
            </Link>
          )}
          enlaceHabitaciones={
            <Link to="/habitaciones/agregar" className={clasesEnlaceBoton}>
              Crear mis habitaciones
            </Link>
          }
          enlaceNueva={
            <Link to="/tarifas/temporadas/nueva" className={clasesEnlaceSecundario}>
              Crear una temporada
            </Link>
          }
          enlaceTemporada={({ temporadaId, nombre }) => (
            <Link
              to="/tarifas/temporadas/$temporadaId"
              params={{ temporadaId }}
              className={clasesEnlaceSecundario}
              aria-label={`Editar la temporada ${nombre}`}
            >
              Editar
            </Link>
          )}
          {...ENLACES_PLANES}
          enlaceRepetir={({ temporadaId, nombre }) => (
            <Link
              to="/tarifas/temporadas/nueva"
              search={{ repetir: temporadaId }}
              className={clasesEnlaceSecundario}
              aria-label={`Repetir la temporada ${nombre}`}
            >
              Repetir
            </Link>
          )}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/tarifas/')({
  component: RutaTarifas,
});

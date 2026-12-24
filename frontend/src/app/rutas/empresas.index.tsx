import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { type HechoCompania, PaginaCompanias } from '@/funcionalidades/companias';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaCompanias } from '../navegacion/pantalla-companias';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer con una empresa. Va en el historial, nunca en la URL. */
    companiaHecha?: HechoCompania;
  }
}

function RutaEmpresas() {
  const enHistorial = useRouterState({ select: (s) => s.location.state.companiaHecha });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  // Se muestra una vez: al recargar o volver atrás ya no es noticia.
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '/empresas', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return (
    <PantallaCompanias volver="/empresas">
      {() => (
        <PaginaCompanias
          hecho={hecho}
          enlaceNueva={
            <Link to="/empresas/nueva" className={clasesEnlaceBoton}>
              Registrar una empresa
            </Link>
          }
          enlaceCompania={({ companiaId, razonSocial, archivada }) => (
            <Link
              to="/empresas/$companiaId"
              params={{ companiaId }}
              className={clasesEnlaceSecundario}
              aria-label={`${archivada ? 'Ver' : 'Editar'} ${razonSocial}`}
            >
              {archivada ? 'Ver' : 'Editar'}
            </Link>
          )}
        />
      )}
    </PantallaCompanias>
  );
}

export const Route = createFileRoute('/empresas/')({
  component: RutaEmpresas,
});

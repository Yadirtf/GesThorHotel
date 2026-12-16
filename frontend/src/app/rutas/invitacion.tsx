import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { PaginaInvitacion } from '@/funcionalidades/invitacion';

import { Acceso } from '../componentes/acceso';

/**
 * Página pública del enlace de invitación. El token viene en el fragmento (#…), que el navegador nunca manda
 * al servidor; se lee una vez y se borra de la barra para que no quede en el historial ni en una captura.
 */
function RutaInvitacion() {
  const navegar = useNavigate();
  const [fragmento] = useState(() => globalThis.location.hash);
  useEffect(() => {
    globalThis.history.replaceState(globalThis.history.state, '', '/invitacion');
  }, []);
  return (
    <Acceso>
      <PaginaInvitacion
        fragmento={fragmento}
        alEntrar={() => void navegar({ to: '/', replace: true })}
        alIrAEntrar={(identificador) =>
          void navegar({ to: '/entrar', state: { identificador }, replace: true })
        }
      />
    </Acceso>
  );
}

export const Route = createFileRoute('/invitacion')({
  component: RutaInvitacion,
});

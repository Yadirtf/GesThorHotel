import { createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router';

import { PaginaContactoDatos } from '@/funcionalidades/huespedes';

import { EnlaceHuespedes, PantallaHuespedes } from '../navegacion/pantalla-huespedes';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaContactoDatos() {
  const navegar = useNavigate();
  const para = useRouterState({ select: (s) => s.location.state.contactoPara });
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaHuespedes volver="/huespedes/autorizacion" permiso="huespedes.configurar">
      {() => (
        <PaginaContactoDatos
          enlaceVolver={<EnlaceHuespedes />}
          alPendiente={alPendiente}
          alGuardar={() =>
            void (para === 'registro'
              ? navegar({ to: '/huespedes/nuevo', replace: true, ignoreBlocker: true })
              : navegar({
                  to: '/huespedes',
                  state: { huespedHecho: 'contacto' },
                  ignoreBlocker: true,
                }))
          }
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/autorizacion')({
  component: RutaContactoDatos,
});

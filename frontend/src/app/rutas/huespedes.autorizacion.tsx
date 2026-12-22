import { createFileRoute, useNavigate } from '@tanstack/react-router';

import { PaginaContactoDatos } from '@/funcionalidades/huespedes';

import {
  EnlaceHuespedes,
  PantallaHuespedes,
  useSalidaConAviso,
} from '../navegacion/pantalla-huespedes';

function RutaContactoDatos() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaHuespedes volver="/huespedes/autorizacion" permiso="huespedes.configurar">
      {() => (
        <PaginaContactoDatos
          enlaceVolver={<EnlaceHuespedes />}
          alPendiente={alPendiente}
          alGuardar={() => void navegar({ to: '/huespedes', ignoreBlocker: true })}
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/autorizacion')({
  component: RutaContactoDatos,
});

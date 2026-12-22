import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaCorregirHuesped } from '@/funcionalidades/huespedes';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import {
  enlaceFicha,
  PantallaHuespedes,
  useSalidaConAviso,
} from '../navegacion/pantalla-huespedes';
import { destinoSeguro } from '../navegacion/volver';

function RutaCorregirHuesped() {
  const { huespedId } = Route.useParams();
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaHuespedes volver={destinoSeguro(`/huespedes/${huespedId}/corregir`)}>
      {() => (
        <PaginaCorregirHuesped
          key={huespedId}
          huespedId={huespedId}
          enlaceVolver={
            <Link
              to="/huespedes/$huespedId"
              params={{ huespedId }}
              className={`${clasesEnlaceTexto} gap-2`}
            >
              <Icono nombre="flecha" className="rotate-180" />
              Volver a la ficha
            </Link>
          }
          enlaceFicha={enlaceFicha}
          alPendiente={alPendiente}
          alGuardar={() =>
            void navegar({
              to: '/huespedes/$huespedId',
              params: { huespedId },
              state: { huespedHecho: 'corregido' },
              replace: true,
              ignoreBlocker: true,
            })
          }
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/$huespedId/corregir')({
  component: RutaCorregirHuesped,
});

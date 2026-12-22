import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaCorregirHuesped } from '@/funcionalidades/huespedes';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { enlaceFicha, PantallaHuespedes } from '../navegacion/pantalla-huespedes';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';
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
          alGuardar={(cambio) =>
            void navegar({
              to: '/huespedes/$huespedId',
              params: { huespedId },
              state: cambio ? { huespedHecho: 'corregido' } : {},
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

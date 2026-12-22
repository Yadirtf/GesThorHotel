import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaNuevoHuesped } from '@/funcionalidades/huespedes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import {
  enlaceContacto,
  enlaceFicha,
  EnlaceHuespedes,
  PantallaHuespedes,
  useSalidaConAviso,
} from '../navegacion/pantalla-huespedes';

function RutaNuevoHuesped() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaHuespedes volver="/huespedes/nuevo">
      {(acceso) => (
        <PaginaNuevoHuesped
          enlaceVolver={<EnlaceHuespedes />}
          enlaceContacto={enlaceContacto(acceso)}
          enlaceBuscar={
            <Link to="/huespedes" ignoreBlocker className={clasesEnlaceSecundario}>
              Buscar otro huésped
            </Link>
          }
          enlaceFicha={enlaceFicha}
          claseEnlace={clasesEnlaceSecundario}
          alPendiente={alPendiente}
          alGuardar={({ huespedId }) =>
            void navegar({
              to: '/huespedes/$huespedId',
              params: { huespedId },
              state: { huespedHecho: 'registrado' },
              replace: true,
              ignoreBlocker: true,
            })
          }
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/nuevo')({
  component: RutaNuevoHuesped,
});

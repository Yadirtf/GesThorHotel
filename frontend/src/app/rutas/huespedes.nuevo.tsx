import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaNuevoHuesped } from '@/funcionalidades/huespedes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import {
  enlaceContacto,
  EnlaceHuespedes,
  PantallaHuespedes,
} from '../navegacion/pantalla-huespedes';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaNuevoHuesped() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaHuespedes volver="/huespedes/nuevo">
      {(acceso) => (
        <PaginaNuevoHuesped
          enlaceVolver={<EnlaceHuespedes />}
          enlaceContacto={enlaceContacto(acceso, 'registro')}
          enlaceBuscar={
            <Link to="/huespedes" ignoreBlocker className={clasesEnlaceSecundario}>
              Buscar otro huésped
            </Link>
          }
          enlaceFicha={(huespedId, texto) => (
            // Ya está registrado: lo escrito aquí no hace falta.
            <Link
              to="/huespedes/$huespedId"
              params={{ huespedId }}
              ignoreBlocker
              className={clasesEnlaceSecundario}
            >
              {texto}
            </Link>
          )}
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

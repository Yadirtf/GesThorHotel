import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaBuscarHuesped } from '@/funcionalidades/huespedes';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { PantallaHuespedes } from '../navegacion/pantalla-huespedes';
import { useHechoHuespedes } from '../navegacion/use-hecho-huespedes';

function RutaHuespedes() {
  const navegar = useNavigate();
  const hecho = useHechoHuespedes();
  return (
    <PantallaHuespedes volver="/huespedes">
      {({ sede }) => (
        <PaginaBuscarHuesped
          key={sede.sedeId}
          hecho={hecho}
          enlaceNuevo={(texto, principal) => (
            <Link
              to="/huespedes/nuevo"
              className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
            >
              {texto}
            </Link>
          )}
          enlaceFicha={(huespedId, nombre) => (
            <Link
              to="/huespedes/$huespedId"
              params={{ huespedId }}
              className={clasesEnlaceSecundario}
              aria-label={`Abrir la ficha de ${nombre}`}
            >
              Abrir ficha
            </Link>
          )}
          enlaceContacto={
            sede.permisos.includes('huespedes.configurar') ? (
              <Link to="/huespedes/autorizacion" className={clasesEnlaceTexto}>
                Contacto para datos personales
              </Link>
            ) : null
          }
          alEncontrar={(huespedId) =>
            void navegar({ to: '/huespedes/$huespedId', params: { huespedId } })
          }
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/')({
  component: RutaHuespedes,
});

import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaClientes } from '@/funcionalidades/clientes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { SeccionesConsola } from '../componentes/secciones-consola';
import { PantallaConsola } from '../navegacion/pantalla-consola';

function RutaClientes() {
  const navegar = useNavigate();
  return (
    <PantallaConsola>
      <SeccionesConsola />
      <PaginaClientes
        alEncontrar={(hotelId) =>
          void navegar({ to: '/consola/clientes/$hotelId', params: { hotelId } })
        }
        enlaceFicha={({ hotelId, razonSocial }) => (
          <Link
            to="/consola/clientes/$hotelId"
            params={{ hotelId }}
            aria-label={`Ver ${razonSocial}`}
            className={clasesEnlaceSecundario}
          >
            Ver
          </Link>
        )}
      />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/clientes/')({ component: RutaClientes });

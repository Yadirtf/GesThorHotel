import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaCliente } from '@/funcionalidades/clientes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceClientes, PantallaConsola, useHechoConsola } from '../navegacion/pantalla-consola';

function RutaCliente() {
  const { hotelId } = Route.useParams();
  const hecho = useHechoConsola();
  return (
    <PantallaConsola>
      <PaginaCliente
        key={hotelId}
        hotelId={hotelId}
        hecho={hecho}
        enlaceVolver={<EnlaceClientes />}
        enlaceDar={
          <Link
            to="/consola/clientes/$hotelId/dar"
            params={{ hotelId }}
            className={clasesEnlaceSecundario}
          >
            Dar un módulo
          </Link>
        }
      />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/clientes/$hotelId/')({ component: RutaCliente });

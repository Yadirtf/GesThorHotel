import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';

import { PaginaCliente } from '@/funcionalidades/clientes';
import { EntrarComoHotel } from '@/funcionalidades/soporte';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceClientes, PantallaConsola, useHechoConsola } from '../navegacion/pantalla-consola';
import { AvisoFinDeVisita, useFinDeVisita } from '../soporte/aviso-fin-de-visita';

function RutaCliente() {
  const { hotelId } = Route.useParams();
  const hecho = useHechoConsola();
  const fin = useFinDeVisita();
  const desde = useRouterState({ select: (s) => s.location.state.__TSR_index });
  return (
    <PantallaConsola>
      <PaginaCliente
        key={hotelId}
        hotelId={hotelId}
        hecho={hecho}
        noticia={({ razonSocial }) =>
          fin ? <AvisoFinDeVisita motivo={fin} hotel={razonSocial} /> : null
        }
        accionEntrar={({ hotelId: id, razonSocial }) => (
          <EntrarComoHotel hotelId={id} razonSocial={razonSocial} desde={desde} />
        )}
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

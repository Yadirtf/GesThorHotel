import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaDar } from '@/funcionalidades/clientes';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaConsola } from '../navegacion/pantalla-consola';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaDar() {
  const { hotelId } = Route.useParams();
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso('No has dado el módulo. ¿Dejarlo sin terminar?');
  const ficha = { to: '/consola/clientes/$hotelId', params: { hotelId } } as const;
  return (
    <PantallaConsola>
      <PaginaDar
        key={hotelId}
        hotelId={hotelId}
        alPendiente={alPendiente}
        enlaceVolver={
          <Link {...ficha} className={`${clasesEnlaceTexto} gap-2`}>
            <Icono nombre="flecha" className="rotate-180" />
            Volver al cliente
          </Link>
        }
        alTerminar={(hecho) =>
          void navegar({
            ...ficha,
            replace: true,
            state: { consolaHecho: hecho },
            ignoreBlocker: true,
          })
        }
      />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/clientes/$hotelId/dar')({ component: RutaDar });

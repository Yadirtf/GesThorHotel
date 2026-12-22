import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaHuesped } from '@/funcionalidades/huespedes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import {
  enlaceContacto,
  EnlaceHuespedes,
  PantallaHuespedes,
} from '../navegacion/pantalla-huespedes';
import { useHechoHuespedes } from '../navegacion/use-hecho-huespedes';
import { destinoSeguro } from '../navegacion/volver';

function RutaHuesped() {
  const { huespedId } = Route.useParams();
  const hecho = useHechoHuespedes();
  return (
    <PantallaHuespedes volver={destinoSeguro(`/huespedes/${huespedId}`)}>
      {(acceso) => (
        <PaginaHuesped
          key={huespedId}
          huespedId={huespedId}
          hecho={hecho}
          enlaceVolver={<EnlaceHuespedes />}
          enlaceCorregir={
            <Link
              to="/huespedes/$huespedId/corregir"
              params={{ huespedId }}
              className={clasesEnlaceSecundario}
            >
              Corregir datos
            </Link>
          }
          enlaceContacto={enlaceContacto(acceso)}
          claseEnlace={clasesEnlaceSecundario}
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/$huespedId/')({
  component: RutaHuesped,
});

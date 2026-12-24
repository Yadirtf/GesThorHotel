import { createFileRoute, Link } from '@tanstack/react-router';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { ElegirCompania } from '@/funcionalidades/companias';
import { PaginaHuesped } from '@/funcionalidades/huespedes';
import { ReservasDeHuesped } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import {
  enlaceContacto,
  EnlaceHuespedes,
  PantallaHuespedes,
} from '../navegacion/pantalla-huespedes';
import { useHechoHuespedes } from '../navegacion/use-hecho-huespedes';
import { destinoSeguro } from '../navegacion/volver';

const enlaceReserva = (sedeId: string) => (numero: number) => (
  <Link
    to="/reservas"
    state={{ buscada: { que: 'reserva', id: String(numero), sedeId } }}
    className={clasesEnlaceSecundario}
    aria-label={`Ver la reserva ${numero}`}
  >
    Ver reserva
  </Link>
);

/** Solo quien maneja las empresas puede registrar la que falta. */
const enlaceNuevaCompania = ({ sede }: AccesoListo) =>
  sede.permisos.includes('companias.gestionar') ? (
    <Link to="/empresas/nueva" className={clasesEnlaceSecundario}>
      Registrar empresa
    </Link>
  ) : null;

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
          elegirCompania={(eleccion) => (
            <ElegirCompania enlaceNueva={enlaceNuevaCompania(acceso)} {...eleccion} />
          )}
          reservas={
            acceso.sede.permisos.includes('reservas.gestionar') ? (
              <ReservasDeHuesped
                key={acceso.sede.sedeId}
                huespedId={huespedId}
                sedeId={acceso.sede.sedeId}
                variasSedes={acceso.acceso.sedes.length > 1}
                enlaceReserva={enlaceReserva(acceso.sede.sedeId)}
              />
            ) : null
          }
          claseEnlace={clasesEnlaceSecundario}
        />
      )}
    </PantallaHuespedes>
  );
}

export const Route = createFileRoute('/huespedes/$huespedId/')({
  component: RutaHuesped,
});

import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaEstadoDeCuenta } from '@/funcionalidades/por-cobrar';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { EnlaceCompanias, soloVeDeudas } from '../navegacion/pantalla-companias';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { destinoSeguro } from '../navegacion/volver';

/** Alineado con el texto que lo rodea, sin perder el alto que necesita el dedo. */
const EN_UNA_LINEA = `${clasesEnlaceTexto} -my-2.5 -ml-1`;

/** Quién la ve lo dice la página: también el contador, que no maneja las empresas. */
function RutaEstadoDeCuenta() {
  const { companiaId } = Route.useParams();
  return (
    <PantallaTrabajo volver={destinoSeguro(`/empresas/${companiaId}/cuenta`)}>
      {(acceso) => (
        <PaginaEstadoDeCuenta
          key={`${acceso.sede.sedeId}-${companiaId}`}
          acceso={acceso}
          companiaId={companiaId}
          enlaceVolver={
            soloVeDeudas(acceso) ? (
              <EnlaceCompanias texto="Lo que te deben las empresas" />
            ) : (
              <EnlaceCompanias />
            )
          }
          enlaceEmpresa={
            acceso.sede.permisos.includes('companias.gestionar') ? (
              <Link to="/empresas/$companiaId" params={{ companiaId }} className={EN_UNA_LINEA}>
                Ver datos de la empresa
              </Link>
            ) : null
          }
          enlaceReserva={({ reservaId, texto }) => (
            <Link to="/reservas/$reservaId/cuenta" params={{ reservaId }} className={EN_UNA_LINEA}>
              {texto}
            </Link>
          )}
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/empresas/$companiaId/cuenta')({
  component: RutaEstadoDeCuenta,
});

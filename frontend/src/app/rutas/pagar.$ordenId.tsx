import { createFileRoute, Link } from '@tanstack/react-router';

import { busquedaDePlan } from '@/funcionalidades/armador-plan';
import { PaginaPago } from '@/funcionalidades/pago-plan';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { EnlaceMiPlan, EnlaceWhatsappPago } from '../navegacion/enlaces-pago';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

const TRANSACCION = /^[\w-]{1,64}$/;

function RutaPagar() {
  const { ordenId } = Route.useParams();
  const { id } = Route.useSearch();
  return (
    <PantallaTrabajo
      volver={id === undefined ? `/pagar/${ordenId}` : `/pagar/${ordenId}?id=${id}`}
      volverAlEntrar
      ancho="angosta"
    >
      {({ acceso }) => (
        <PaginaPago
          key={ordenId}
          ordenId={ordenId}
          transaccion={id}
          hotel={acceso.sedes}
          enlaceArmador={(orden, principal) => (
            <Link
              to="/arma-tu-plan"
              search={orden ? busquedaDePlan(orden) : {}}
              className={principal ? clasesEnlaceBoton : clasesEnlaceTexto}
            >
              {orden ? 'Cambiar mi plan' : 'Armar mi plan'}
            </Link>
          )}
          enlaceOtraVez={
            <Link
              to="/pagar/$ordenId"
              params={{ ordenId }}
              search={{}}
              className={clasesEnlaceTexto}
            >
              Volver a pagar
            </Link>
          }
          enlaceWhatsapp={<EnlaceWhatsappPago />}
          enlaceInicio={(principal) => (
            <Link to="/" className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          )}
          enlaceMiPlan={(principal) => <EnlaceMiPlan principal={principal} />}
          enlaceArmarOtraVez={(orden) => (
            <Link to="/arma-tu-plan" search={busquedaDePlan(orden)} className={clasesEnlaceBoton}>
              Armar mi plan otra vez
            </Link>
          )}
          enlaceReclamo={(referencia) => <EnlaceWhatsappPago reclamo={referencia} />}
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/pagar/$ordenId')({
  // Wompi vuelve con «?id=<transacción>&env=test». El enrutador lee un id de solo cifras como número.
  // Se escribe el id aunque no sirva: si se omite, el enrutador deja el que venía en la dirección.
  validateSearch: ({ id }: Record<string, unknown>): { readonly id?: string | undefined } => {
    const texto = typeof id === 'number' ? String(id) : id;
    return typeof texto === 'string' && TRANSACCION.test(texto) ? { id: texto } : { id: undefined };
  },
  component: RutaPagar,
});

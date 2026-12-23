import { createFileRoute, Link } from '@tanstack/react-router';

import { busquedaDePlan } from '@/funcionalidades/armador-plan';
import { PaginaPago } from '@/funcionalidades/pago-plan';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { ENLACE_WHATSAPP } from '../hoteles/contacto';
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
      {() => (
        <PaginaPago
          key={ordenId}
          ordenId={ordenId}
          transaccion={id}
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
          enlaceWhatsapp={
            <a href={ENLACE_WHATSAPP} rel="noopener noreferrer" className={clasesEnlaceSecundario}>
              Escríbenos por WhatsApp
            </a>
          }
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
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

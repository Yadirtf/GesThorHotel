import { Link } from '@tanstack/react-router';

import { ENLACE_WHATSAPP, enlaceWhatsappCon } from '../hoteles/contacto';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';

const clases = (principal: boolean) => (principal ? clasesEnlaceBoton : clasesEnlaceSecundario);

/** Al pago que se dejó a medias. */
export const EnlaceMiPago = ({ ordenId }: { readonly ordenId: string }) => (
  <Link to="/pagar/$ordenId" params={{ ordenId }} className={clases(false)}>
    Ver mi pago
  </Link>
);

export const EnlaceMiPlan = ({ principal }: { readonly principal: boolean }) => (
  <Link to="/mi-plan" className={clases(principal)}>
    Ver mi plan
  </Link>
);

/** Con la referencia de un pago que no activó nada, el mensaje ya va escrito y es lo principal. */
export const EnlaceWhatsappPago = ({ reclamo }: { readonly reclamo?: string }) => (
  <a
    href={
      reclamo
        ? enlaceWhatsappCon(
            `Hola, hice un pago en GesThorHotel que no activó un plan. Referencia: ${reclamo}.`,
          )
        : ENLACE_WHATSAPP
    }
    rel="noopener noreferrer"
    className={clases(reclamo !== undefined)}
  >
    Escríbenos por WhatsApp
  </a>
);

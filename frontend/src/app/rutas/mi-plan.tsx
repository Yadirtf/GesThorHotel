import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaMiPlan } from '@/funcionalidades/pago-plan';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceMiPago } from '../navegacion/enlaces-pago';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaMiPlan() {
  return (
    <PantallaTrabajo volver="/mi-plan" ancho="angosta">
      {(acceso) => (
        <PaginaMiPlan
          acceso={acceso}
          enlacePago={(ordenId) => <EnlaceMiPago ordenId={ordenId} />}
          enlaceVerPlanes={
            <Link to="/arma-tu-plan" className={clasesEnlaceBoton}>
              Ver planes y precios
            </Link>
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

export const Route = createFileRoute('/mi-plan')({ component: RutaMiPlan });

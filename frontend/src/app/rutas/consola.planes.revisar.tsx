import { createFileRoute } from '@tanstack/react-router';

import { PaginaRevisar } from '@/funcionalidades/consola';

import { EnlaceEditarPlan, EnlaceSueltos } from '../componentes/enlaces-planes';
import {
  EnlacePlanes,
  PantallaConsola,
  useFormularioDeConsola,
} from '../navegacion/pantalla-consola';

function RutaRevisar() {
  const { alTerminar } = useFormularioDeConsola();
  return (
    <PantallaConsola>
      <PaginaRevisar
        enlaceVolver={<EnlacePlanes />}
        enlaceEditar={(plan) => <EnlaceEditarPlan key={plan.planId} {...plan} />}
        enlaceSueltos={<EnlaceSueltos />}
        alTerminar={alTerminar}
      />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/planes/revisar')({
  component: RutaRevisar,
});

import { createFileRoute } from '@tanstack/react-router';

import { PaginaEditarPlan } from '@/funcionalidades/consola';

import {
  EnlacePlanes,
  PantallaConsola,
  useFormularioDeConsola,
} from '../navegacion/pantalla-consola';

function RutaEditarPlan() {
  const { planId } = Route.useParams();
  const formulario = useFormularioDeConsola();
  return (
    <PantallaConsola>
      <PaginaEditarPlan
        key={planId}
        planId={planId}
        enlaceVolver={<EnlacePlanes />}
        {...formulario}
      />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/planes/$planId')({
  component: RutaEditarPlan,
});

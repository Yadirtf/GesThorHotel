import { createFileRoute } from '@tanstack/react-router';

import { PaginaEditarPlan } from '@/funcionalidades/consola';

import {
  EnlacePlanes,
  PantallaConsola,
  useFormularioDeConsola,
} from '../navegacion/pantalla-consola';

function RutaNuevoPlan() {
  const formulario = useFormularioDeConsola();
  return (
    <PantallaConsola>
      <PaginaEditarPlan planId={undefined} enlaceVolver={<EnlacePlanes />} {...formulario} />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/planes/nuevo')({
  component: RutaNuevoPlan,
});

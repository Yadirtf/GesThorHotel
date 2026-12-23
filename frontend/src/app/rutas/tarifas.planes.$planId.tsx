import { createFileRoute } from '@tanstack/react-router';

import { PaginaPlan } from '@/funcionalidades/tarifas';

import { EnlaceTarifas } from '../navegacion/enlace-tarifas';
import { PantallaTarifas, useFormularioDeTarifas } from '../navegacion/pantalla-tarifas';
import { destinoSeguro } from '../navegacion/volver';

function RutaPlan() {
  const { planId } = Route.useParams();
  const formulario = useFormularioDeTarifas();
  return (
    <PantallaTarifas volver={destinoSeguro(`/tarifas/planes/${planId}`)} ancho="angosta">
      {({ sede }) => (
        <PaginaPlan
          key={`${sede.sedeId}-${planId}`}
          sedeId={sede.sedeId}
          planId={planId}
          enlaceVolver={<EnlaceTarifas />}
          {...formulario}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/tarifas/planes/$planId')({
  component: RutaPlan,
});

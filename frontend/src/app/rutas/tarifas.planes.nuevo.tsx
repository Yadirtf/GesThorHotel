import { createFileRoute } from '@tanstack/react-router';

import { PaginaNuevoPlan } from '@/funcionalidades/tarifas';

import { EnlaceTarifas } from '../navegacion/enlace-tarifas';
import { PantallaTarifas, useFormularioDeTarifas } from '../navegacion/pantalla-tarifas';

function RutaNuevoPlan() {
  const formulario = useFormularioDeTarifas();
  return (
    <PantallaTarifas volver="/tarifas/planes/nuevo" ancho="angosta">
      {({ sede }) => (
        <PaginaNuevoPlan
          key={sede.sedeId}
          sedeId={sede.sedeId}
          enlaceVolver={<EnlaceTarifas />}
          {...formulario}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/tarifas/planes/nuevo')({
  component: RutaNuevoPlan,
});

import { createFileRoute } from '@tanstack/react-router';

import { PaginaPrecios } from '@/funcionalidades/tarifas';

import { EnlaceCrearHabitaciones } from '../navegacion/enlace-crear-habitaciones';
import { EnlaceTarifas } from '../navegacion/enlace-tarifas';
import { PantallaTarifas, useFormularioDeTarifas } from '../navegacion/pantalla-tarifas';

function RutaPrecios() {
  const formulario = useFormularioDeTarifas();
  return (
    <PantallaTarifas volver="/tarifas/precios" ancho="angosta">
      {({ sede }) => (
        <PaginaPrecios
          key={sede.sedeId}
          sedeId={sede.sedeId}
          enlaceVolver={<EnlaceTarifas />}
          enlaceHabitaciones={<EnlaceCrearHabitaciones />}
          {...formulario}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/tarifas/precios')({
  component: RutaPrecios,
});

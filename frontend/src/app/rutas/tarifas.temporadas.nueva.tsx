import { createFileRoute } from '@tanstack/react-router';

import { PaginaNuevaTemporada } from '@/funcionalidades/tarifas';

import { EnlaceCrearHabitaciones } from '../navegacion/enlace-crear-habitaciones';
import { EnlaceTarifas } from '../navegacion/enlace-tarifas';
import { PantallaTarifas, useFormularioDeTarifas } from '../navegacion/pantalla-tarifas';

function RutaNuevaTemporada() {
  const { repetir } = Route.useSearch();
  const formulario = useFormularioDeTarifas();
  return (
    <PantallaTarifas volver="/tarifas/temporadas/nueva" ancho="angosta">
      {({ sede }) => (
        <PaginaNuevaTemporada
          key={sede.sedeId}
          sedeId={sede.sedeId}
          repetir={repetir}
          enlaceVolver={<EnlaceTarifas />}
          enlaceHabitaciones={<EnlaceCrearHabitaciones />}
          {...formulario}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/tarifas/temporadas/nueva')({
  // Solo se usa para buscar entre las temporadas de la sede: un id que no esté se ignora.
  validateSearch: ({ repetir }: Record<string, unknown>): { repetir?: string } =>
    typeof repetir === 'string' && repetir.length <= 36 ? { repetir } : {},
  component: RutaNuevaTemporada,
});

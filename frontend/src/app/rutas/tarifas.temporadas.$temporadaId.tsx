import { createFileRoute } from '@tanstack/react-router';

import { PaginaTemporada } from '@/funcionalidades/tarifas';

import { EnlaceTarifas } from '../navegacion/enlace-tarifas';
import { PantallaTarifas, useFormularioDeTarifas } from '../navegacion/pantalla-tarifas';
import { destinoSeguro } from '../navegacion/volver';

function RutaTemporada() {
  const { temporadaId } = Route.useParams();
  const formulario = useFormularioDeTarifas();
  return (
    <PantallaTarifas volver={destinoSeguro(`/tarifas/temporadas/${temporadaId}`)} ancho="angosta">
      {({ sede }) => (
        <PaginaTemporada
          key={`${sede.sedeId}-${temporadaId}`}
          sedeId={sede.sedeId}
          temporadaId={temporadaId}
          enlaceVolver={<EnlaceTarifas />}
          {...formulario}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/tarifas/temporadas/$temporadaId')({
  component: RutaTemporada,
});

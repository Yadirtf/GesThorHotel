import { createFileRoute } from '@tanstack/react-router';

import { PaginaCompania } from '@/funcionalidades/companias';

import {
  EnlaceCompanias,
  PantallaCompanias,
  useFormularioDeCompanias,
} from '../navegacion/pantalla-companias';
import { destinoSeguro } from '../navegacion/volver';

function RutaEmpresa() {
  const { companiaId } = Route.useParams();
  const { alPendiente, volver } = useFormularioDeCompanias();
  return (
    <PantallaCompanias volver={destinoSeguro(`/empresas/${companiaId}`)} ancho="angosta">
      {() => (
        <PaginaCompania
          key={companiaId}
          companiaId={companiaId}
          enlaceVolver={<EnlaceCompanias />}
          alPendiente={alPendiente}
          alGuardar={({ razonSocial }) => {
            volver({ texto: `Guardaste los datos de ${razonSocial}` });
          }}
          alArchivar={({ companiaId: archivada, razonSocial }) => {
            volver({
              texto: `Archivaste ${razonSocial}`,
              archivada: { companiaId: archivada, razonSocial },
            });
          }}
        />
      )}
    </PantallaCompanias>
  );
}

export const Route = createFileRoute('/empresas/$companiaId')({
  component: RutaEmpresa,
});

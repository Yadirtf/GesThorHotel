import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaCompania } from '@/funcionalidades/companias';
import { TarjetaConvenio } from '@/funcionalidades/tarifas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { useHechoConvenio } from '../navegacion/use-hecho-convenio';
import {
  EnlaceCompanias,
  PantallaCompanias,
  useFormularioDeCompanias,
} from '../navegacion/pantalla-companias';
import { destinoSeguro } from '../navegacion/volver';

function RutaEmpresa() {
  const { companiaId } = Route.useParams();
  const { alPendiente, volver } = useFormularioDeCompanias();
  const hecho = useHechoConvenio();
  return (
    <PantallaCompanias volver={destinoSeguro(`/empresas/${companiaId}`)} ancho="angosta">
      {({ sede }) => (
        <PaginaCompania
          key={companiaId}
          companiaId={companiaId}
          puedeFiar={sede.permisos.includes('companias.fiar')}
          enlaceVolver={<EnlaceCompanias />}
          alPendiente={alPendiente}
          convenio={
            sede.permisos.includes('tarifas.gestionar') ? (
              <TarjetaConvenio
                key={sede.sedeId}
                sede={sede}
                companiaId={companiaId}
                hecho={hecho}
                enlaceCambiar={(texto) => (
                  <Link
                    to="/empresas/$companiaId/convenio"
                    params={{ companiaId }}
                    className={clasesEnlaceSecundario}
                  >
                    {texto}
                  </Link>
                )}
              />
            ) : null
          }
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

export const Route = createFileRoute('/empresas/$companiaId/')({
  component: RutaEmpresa,
});

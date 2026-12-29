import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaCompania } from '@/funcionalidades/companias';
import { TarjetaCuentaEmpresa, useLoQueDeben } from '@/funcionalidades/por-cobrar';
import { TarjetaConvenio } from '@/funcionalidades/tarifas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceEstadoDeCuenta } from '../componentes/enlace-estado-cuenta';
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
      {({ acceso, sede }) => (
        <PaginaCompania
          key={companiaId}
          companiaId={companiaId}
          puedeFiar={sede.permisos.includes('companias.fiar')}
          enlaceVolver={<EnlaceCompanias />}
          alPendiente={alPendiente}
          cuenta={
            sede.permisos.includes('cartera.ver') ? (
              <CuentaDeLaEmpresa
                sedeId={sede.sedeId}
                variasSedes={acceso.sedes.length > 1}
                companiaId={companiaId}
              />
            ) : null
          }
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

function CuentaDeLaEmpresa({
  sedeId,
  variasSedes,
  companiaId,
}: {
  readonly sedeId: string;
  readonly variasSedes: boolean;
  readonly companiaId: string;
}) {
  const deudas = useLoQueDeben(sedeId, true);
  const enlace = <EnlaceEstadoDeCuenta companiaId={companiaId} texto="Ver estado de cuenta" />;
  return <TarjetaCuentaEmpresa {...{ deudas, companiaId, variasSedes, enlace }} />;
}

export const Route = createFileRoute('/empresas/$companiaId/')({
  component: RutaEmpresa,
});

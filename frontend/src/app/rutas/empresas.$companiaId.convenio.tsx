import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { useNombreCompania } from '@/funcionalidades/companias';
import { PaginaConvenio } from '@/funcionalidades/tarifas';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTarifas } from '../navegacion/pantalla-tarifas';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';
import { destinoSeguro } from '../navegacion/volver';

function RutaConvenio() {
  const { companiaId } = Route.useParams();
  const empresa = useNombreCompania(companiaId);
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  const planCreado = useRouterState({ select: (s) => s.location.state.planCreado });
  return (
    <PantallaTarifas volver={destinoSeguro(`/empresas/${companiaId}/convenio`)} ancho="angosta">
      {({ sede }) => (
        <PaginaConvenio
          key={`${sede.sedeId}-${companiaId}`}
          sede={sede}
          companiaId={companiaId}
          empresa={empresa}
          enlaceVolver={
            <Link
              to="/empresas/$companiaId"
              params={{ companiaId }}
              className={`${clasesEnlaceTexto} gap-2`}
            >
              <Icono nombre="flecha" className="rotate-180" />
              Volver a la empresa
            </Link>
          }
          enlaceNuevoPlan={
            <Link
              to="/tarifas/planes/nuevo"
              search={{ paraEmpresa: companiaId }}
              className={clasesEnlaceSecundario}
            >
              Crear un plan de convenio
            </Link>
          }
          planCreado={planCreado}
          alPendiente={alPendiente}
          alTerminar={(queda) => {
            void navegar({
              to: '/empresas/$companiaId',
              params: { companiaId },
              state: { convenioHecho: queda ? 'puesto' : 'quitado' },
              ignoreBlocker: true,
            });
          }}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/empresas/$companiaId/convenio')({
  component: RutaConvenio,
});

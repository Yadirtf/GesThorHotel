import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaNuevoPlan } from '@/funcionalidades/tarifas';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { EnlaceTarifas } from '../navegacion/enlace-tarifas';
import { PantallaTarifas, useFormularioDeTarifas } from '../navegacion/pantalla-tarifas';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function RutaNuevoPlan() {
  const { paraEmpresa } = Route.useSearch();
  const { alTerminar, ...formulario } = useFormularioDeTarifas();
  const navegar = useNavigate();
  return (
    <PantallaTarifas volver="/tarifas/planes/nuevo" ancho="angosta">
      {({ sede }) => (
        <PaginaNuevoPlan
          key={sede.sedeId}
          sedeId={sede.sedeId}
          enlaceVolver={
            paraEmpresa === undefined ? (
              <EnlaceTarifas />
            ) : (
              <Link
                to="/empresas/$companiaId/convenio"
                params={{ companiaId: paraEmpresa }}
                className={`${clasesEnlaceTexto} gap-2`}
              >
                <Icono nombre="flecha" className="rotate-180" />
                Volver a su convenio
              </Link>
            )
          }
          paraEmpresa={paraEmpresa !== undefined}
          {...formulario}
          alTerminar={(hecho, { planId }) => {
            if (paraEmpresa === undefined) {
              alTerminar(hecho);
              return;
            }
            void navegar({
              to: '/empresas/$companiaId/convenio',
              params: { companiaId: paraEmpresa },
              state: { planCreado: planId },
              replace: true,
              ignoreBlocker: true,
            });
          }}
        />
      )}
    </PantallaTarifas>
  );
}

export const Route = createFileRoute('/tarifas/planes/nuevo')({
  // A quién se le va a poner: al crearlo se vuelve a ella. Si no es de este hotel, su pantalla lo dice.
  validateSearch: ({ paraEmpresa }: Record<string, unknown>): { paraEmpresa?: string } =>
    typeof paraEmpresa === 'string' && UUID.test(paraEmpresa) ? { paraEmpresa } : {},
  component: RutaNuevoPlan,
});

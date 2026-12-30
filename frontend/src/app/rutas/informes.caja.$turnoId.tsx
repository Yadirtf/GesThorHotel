import { createFileRoute, Link, useRouter, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaCajaDelInforme } from '@/funcionalidades/caja';
import { leerPeriodo, type PeriodoPedido } from '@/funcionalidades/informes';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { destinoSeguro } from '../navegacion/volver';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Se tocó una caja en la lista del informe. */
    deInformeCaja?: boolean;
  }
}

/** Si se vino de la lista se vuelve atrás de verdad, a la misma altura: son muchas y se revisan una por una. */
function EnlaceVolver({ pedido }: { readonly pedido: PeriodoPedido }) {
  const { history } = useRouter();
  const deLaLista = useRouterState({ select: (s) => s.location.state.deInformeCaja === true });
  return (
    <Link
      to="/informes/caja"
      search={pedido}
      onClick={(e) => {
        if (!deLaLista || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        history.back();
      }}
      className={`${clasesEnlaceTexto} gap-2`}
    >
      <Icono nombre="flecha" className="rotate-180" />
      Informe de caja
    </Link>
  );
}

function RutaCajaDelInforme() {
  const { turnoId } = Route.useParams();
  const pedido = Route.useSearch();
  return (
    <PantallaTrabajo volver={destinoSeguro(`/informes/caja/${turnoId}`)} ancho="ancha">
      {({ sede }) => (
        <PaginaCajaDelInforme
          key={`${sede.sedeId}${turnoId}`}
          sede={sede}
          turnoId={turnoId}
          enlaceVolver={<EnlaceVolver pedido={pedido} />}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/informes/caja/$turnoId')({
  // Las del informe de donde se vino, para volver a ellas.
  validateSearch: (busqueda: Record<string, unknown>): PeriodoPedido => leerPeriodo(busqueda),
  component: RutaCajaDelInforme,
});

import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';

import { useEffect, useState } from 'react';

import { type Filtros, leerFiltros, PaginaLimpieza } from '@/funcionalidades/limpieza';

import { useBuscada } from '../buscador/use-buscada';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de repartir. Va en el historial, nunca en la URL. */
    limpiezaHecho?: string;
  }
}

const PREGUNTA = 'Hay un cambio de habitación sin guardar. ¿Salir sin guardarlo?';

/** Se muestra una vez: al recargar o volver atrás ya no es noticia. */
function useHecho(): string | undefined {
  const enHistorial = useRouterState({ select: (s) => s.location.state.limpiezaHecho });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '/limpieza', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return typeof hecho === 'string' && hecho.length <= 200 ? hecho : undefined;
}

function RutaLimpieza() {
  const hecho = useHecho();
  const filtros = Route.useSearch();
  const navegar = useNavigate();
  const buscada = useBuscada('habitacion');
  const enSede = (sedeId: string) => {
    const hallada = buscada(sedeId);
    return hallada && { habitacionId: hallada.id, vez: hallada.vez };
  };
  const alPendiente = useSalidaConAviso(PREGUNTA);
  return (
    <PantallaTrabajo volver="/limpieza" ancho="ancha">
      {({ sede, acceso }) => (
        <PaginaLimpieza
          key={sede.sedeId}
          miembroId={acceso.miembroId ?? ''}
          hecho={hecho}
          enlaceRepartir={(texto) => (
            <Link to="/limpieza/repartir" className={clasesEnlaceSecundario}>
              {texto}
            </Link>
          )}
          sede={sede}
          filtros={filtros}
          buscada={enSede(sede.sedeId)}
          alFiltrar={(nuevos) =>
            void navegar({
              to: '/limpieza',
              search: nuevos,
              replace: true,
              resetScroll: false,
              // Filtrar no es salir: sigue en la misma pantalla.
              ignoreBlocker: true,
            })
          }
          alPendiente={alPendiente}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
          enlaceAgregar={
            <Link to="/habitaciones/agregar" className={clasesEnlaceBoton}>
              Agregar habitaciones
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/limpieza/')({
  validateSearch: (busqueda: Record<string, unknown>): Filtros => leerFiltros(busqueda),
  component: RutaLimpieza,
});

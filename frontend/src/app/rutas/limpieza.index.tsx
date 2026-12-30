import {
  createFileRoute,
  Link,
  Navigate,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';

import { useEffect, useState } from 'react';

import { Pagina } from '@/compartido/ui/pagina';
import {
  type Filtros,
  leerFiltros,
  PaginaLimpieza,
  PaginaSinSenal,
} from '@/funcionalidades/limpieza';
import { useSesion } from '@/funcionalidades/sesion';

import { useBuscada } from '../buscador/use-buscada';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { useAbiertaSinSenal } from '../navegacion/use-abierta-sin-senal';
import { useConservarFoco } from '../navegacion/use-conservar-foco';
import { useEquipoCompartido } from '../navegacion/use-equipo-compartido';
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
  const { sesion } = useSesion();
  const { motivo, lista, seguia } = useAbiertaSinSenal();
  useConservarFoco(motivo === null);
  if (motivo) {
    return (
      <Pagina ancho="ancha">
        <PaginaSinSenal lista={lista} motivo={motivo} />
      </Pagina>
    );
  }
  if (seguia === 'sin-sesion' && sesion.estado === 'anonima') {
    return (
      <Navigate
        to="/entrar"
        search={{ volver: '/limpieza' }}
        state={{ terminoSinSenal: true }}
        replace
      />
    );
  }
  return <LimpiezaConSesion seguia={seguia !== null} />;
}

function LimpiezaConSesion({ seguia }: { readonly seguia: boolean }) {
  const { sesion } = useSesion();
  const compartido = useEquipoCompartido();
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
          cuenta={sesion.estado === 'activa' ? sesion.perfil.correo : ''}
          compartido={compartido}
          seguia={seguia}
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

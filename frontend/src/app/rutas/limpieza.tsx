import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { type Filtros, leerFiltros, PaginaLimpieza } from '@/funcionalidades/limpieza';

import { useBuscada } from '../buscador/use-buscada';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

const PREGUNTA = 'Hay un cambio de habitación sin guardar. ¿Salir sin guardarlo?';

function RutaLimpieza() {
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
      {({ sede }) => (
        <PaginaLimpieza
          key={sede.sedeId}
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

export const Route = createFileRoute('/limpieza')({
  validateSearch: (busqueda: Record<string, unknown>): Filtros => leerFiltros(busqueda),
  component: RutaLimpieza,
});

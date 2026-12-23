import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { ConPermisoHabitaciones, PaginaHabitaciones } from '@/funcionalidades/habitaciones';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer con un tipo de habitación. Va en el historial, nunca en la URL. */
    habitacionesHecho?: string;
  }
}

const ENLACE_IMPORTAR = (
  <Link to="/habitaciones/importar" className={clasesEnlaceSecundario}>
    Subir desde Excel
  </Link>
);
const ENLACE_NUEVO_TIPO = (
  <Link to="/habitaciones/tipos/nuevo" className={clasesEnlaceSecundario}>
    Crear un tipo
  </Link>
);

function RutaHabitaciones() {
  const enHistorial = useRouterState({ select: (s) => s.location.state.habitacionesHecho });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  // Se muestra una vez: al recargar o volver atrás ya no es noticia.
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '/habitaciones', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return (
    <PantallaTrabajo volver="/habitaciones">
      {(acceso) => (
        <ConPermisoHabitaciones
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          <PaginaHabitaciones
            key={acceso.sede.sedeId}
            sede={acceso.sede}
            hecho={typeof hecho === 'string' && hecho.length <= 200 ? hecho : undefined}
            enlaceAgregar={(texto) => (
              <Link to="/habitaciones/agregar" className={clasesEnlaceBoton}>
                {texto}
              </Link>
            )}
            enlaceImportar={ENLACE_IMPORTAR}
            enlaceImportacion={(importacion, texto) => (
              <Link
                to="/habitaciones/importar"
                search={{ importacion }}
                className={clasesEnlaceTexto}
              >
                {texto}
              </Link>
            )}
            enlaceNuevoTipo={ENLACE_NUEVO_TIPO}
            enlaceTipo={(tipo) => (
              <Link
                to="/habitaciones/tipos/$tipoId"
                params={{ tipoId: tipo.tipoId }}
                className={clasesEnlaceSecundario}
                aria-label={`Editar el tipo ${tipo.nombre}`}
              >
                Editar
              </Link>
            )}
          />
        </ConPermisoHabitaciones>
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/habitaciones/')({
  component: RutaHabitaciones,
});

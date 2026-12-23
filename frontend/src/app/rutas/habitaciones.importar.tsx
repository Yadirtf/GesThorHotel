import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { ConPermisoHabitaciones, PaginaImportar } from '@/funcionalidades/habitaciones';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceHabitaciones } from '../navegacion/enlace-habitaciones';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { SiguientePaso } from '../navegacion/siguiente-paso';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

interface Busqueda {
  /** La lista ya enviada: al recargar o volver se sigue viendo cómo va. */
  readonly importacion?: string;
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function RutaImportar() {
  const { importacion } = Route.useSearch();
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso(
    'Aún no has creado las habitaciones. ¿Salir y perder lo que llevas?',
  );
  return (
    <PantallaTrabajo volver="/habitaciones/importar" ancho="angosta" escribe>
      {(acceso) => (
        <ConPermisoHabitaciones
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          <PaginaImportar
            key={acceso.sede.sedeId}
            sede={acceso.sede}
            importacionId={importacion}
            alPendiente={alPendiente}
            alSeguir={(importacionId) =>
              void navegar({
                to: '/habitaciones/importar',
                search: importacionId === null ? {} : { importacion: importacionId },
                replace: true,
                ignoreBlocker: true,
              })
            }
            enlaceVolver={<EnlaceHabitaciones />}
            enlaceVer={
              <SiguientePaso
                tras="habitaciones"
                className={clasesEnlaceBoton}
                habitual={
                  <Link to="/habitaciones" className={clasesEnlaceBoton}>
                    Ver las habitaciones
                  </Link>
                }
              />
            }
          />
        </ConPermisoHabitaciones>
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/habitaciones/importar')({
  component: RutaImportar,
  validateSearch: (busqueda: Record<string, unknown>): Busqueda =>
    typeof busqueda.importacion === 'string' && UUID.test(busqueda.importacion)
      ? { importacion: busqueda.importacion }
      : {},
});

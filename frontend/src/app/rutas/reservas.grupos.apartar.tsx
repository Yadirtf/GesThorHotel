import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaApartar } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { empresasPara } from '../componentes/enlace-nueva-compania';
import { EnlaceListaGrupos, VolverAGrupos } from '../componentes/enlaces-grupo';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { enlaceContacto } from '../navegacion/pantalla-huespedes';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaApartar() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaReservas volver="/reservas/grupos/apartar" escribe conContrasena>
      {(acceso) => (
        <PaginaApartar
          key={acceso.sede.sedeId}
          sede={acceso.sede}
          titulo="Apartar habitaciones"
          existente={null}
          empresas={empresasPara(acceso, 'apartar')}
          enlaceVolver={<VolverAGrupos />}
          enlaceGrupos={<EnlaceListaGrupos texto="Ver los grupos" />}
          enlaceGrupo={(grupoId) => (
            <Link
              to="/reservas/grupos/$grupoId"
              params={{ grupoId }}
              className={clasesEnlaceSecundario}
            >
              Ver el grupo
            </Link>
          )}
          enlaceHabitaciones={enlaceInventario(acceso.sede.permisos)}
          enlaceTarifas={enlacePrecios(acceso.sede.permisos)}
          enlaceContacto={enlaceContacto(acceso)}
          claseEnlace={clasesEnlaceSecundario}
          alPendiente={alPendiente}
          alQuedar={(grupoId) =>
            void navegar({
              to: '/reservas/grupos/$grupoId',
              params: { grupoId },
              replace: true,
              ignoreBlocker: true,
            })
          }
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/grupos/apartar')({
  component: RutaApartar,
});

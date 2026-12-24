import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaVenderGrupo } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { empresasPara } from '../componentes/enlace-nueva-compania';
import { EnlaceApartar, EnlaceListaGrupos, VolverAGrupos } from '../componentes/enlaces-grupo';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { enlaceContacto } from '../navegacion/pantalla-huespedes';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaNuevoGrupo() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaReservas volver="/reservas/grupos/nuevo" escribe conContrasena>
      {(acceso) => (
        <PaginaVenderGrupo
          key={acceso.sede.sedeId}
          sede={acceso.sede}
          titulo="Reservar un grupo"
          existente={null}
          empresas={empresasPara(acceso, 'grupo')}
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
          enlaceApartar={(alTocar) => <EnlaceApartar alTocar={alTocar} />}
          enlaceHabitaciones={enlaceInventario(acceso.sede.permisos)}
          enlaceTarifas={enlacePrecios(acceso.sede.permisos)}
          enlaceUnaSola={
            <Link to="/reservas/nueva" className={clasesEnlaceTexto}>
              Ir a Nueva reserva
            </Link>
          }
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

export const Route = createFileRoute('/reservas/grupos/nuevo')({
  component: RutaNuevoGrupo,
});

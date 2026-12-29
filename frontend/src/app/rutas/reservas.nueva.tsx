import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaNuevaReserva } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { empresasPara } from '../componentes/enlace-nueva-compania';
import { EnlaceRecibir } from '../componentes/enlace-recibir';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { enlaceContacto } from '../navegacion/pantalla-huespedes';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaNuevaReserva() {
  const navegar = useNavigate();
  const { sesion } = useSesion();
  const alPendiente = useSalidaConAviso();
  const conPin = sesion.estado === 'activa' && sesion.perfil.conPin;
  return (
    <PantallaReservas volver="/reservas/nueva" escribe>
      {(acceso) => (
        <PaginaNuevaReserva
          key={acceso.sede.sedeId}
          sede={acceso.sede}
          enlaceVolver={<EnlaceVolverReservas />}
          enlaceGrupo={
            conPin
              ? null
              : (alIr) => (
                  <>
                    ¿Son varias habitaciones?{' '}
                    <Link to="/reservas/grupos/nuevo" className={clasesEnlaceTexto} onClick={alIr}>
                      Reserva un grupo
                    </Link>
                  </>
                )
          }
          enlaceRecibir={
            <>
              ¿Ya está en el hotel? <EnlaceRecibir texto="Recíbelo sin reserva" />
            </>
          }
          enlaceHabitaciones={enlaceInventario(acceso.sede.permisos)}
          enlaceTarifas={enlacePrecios(acceso.sede.permisos)}
          empresa={conPin ? null : empresasPara(acceso, 'reserva')}
          enlaceContacto={enlaceContacto(acceso)}
          claseEnlace={clasesEnlaceSecundario}
          alPendiente={alPendiente}
          alCrear={() => void navegar({ to: '/reservas', ignoreBlocker: true })}
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/nueva')({
  component: RutaNuevaReserva,
});

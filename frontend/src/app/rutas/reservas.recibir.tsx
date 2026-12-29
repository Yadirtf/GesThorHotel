import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useState } from 'react';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { PaginaRecibir } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { empresasPara } from '../componentes/enlace-nueva-compania';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { enlaceInventario, enlacePrecios } from '../componentes/enlaces-inventario';
import { marcarLimpia } from '../componentes/marcar-limpia';
import { enlaceContacto } from '../navegacion/pantalla-huespedes';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RecibirEnSede({ acceso }: { readonly acceso: AccesoListo }) {
  const navegar = useNavigate();
  const { sesion } = useSesion();
  const alPendiente = useSalidaConAviso();
  const { sede } = acceso;
  // Del check-in se vuelve a donde se estaba antes de venir aquí.
  const [{ delCalendario, deLlegadas }] = useState(
    useRouterState({ select: (s) => s.location.state }),
  );
  return (
    <PaginaRecibir
      sede={sede}
      enlaceVolver={<EnlaceVolverReservas />}
      enlaceHabitaciones={enlaceInventario(sede.permisos)}
      enlaceTarifas={enlacePrecios(sede.permisos)}
      enlaceLlegadas={
        <Link to="/llegadas" className={clasesEnlaceSecundario}>
          Ver Llegadas
        </Link>
      }
      enlaceSalidas={
        <Link to="/llegadas" search={{ ver: 'salen' }} className={clasesEnlaceSecundario}>
          Ver quién sale hoy
        </Link>
      }
      empresa={
        sesion.estado === 'activa' && sesion.perfil.conPin ? null : empresasPara(acceso, 'recibir')
      }
      marcarLimpia={sede.permisos.includes('estados.limpiar') ? marcarLimpia : null}
      enlaceContacto={enlaceContacto(acceso)}
      claseEnlace={clasesEnlaceSecundario}
      alPendiente={alPendiente}
      alRecibir={({ reservaId }) =>
        void navegar({
          to: '/reservas/$reservaId/check-in',
          params: { reservaId },
          state: {
            recienRecibido: true,
            ...(delCalendario && { delCalendario }),
            ...(deLlegadas && { deLlegadas }),
          },
          // «Atrás» no vuelve a un formulario que ya se envió.
          replace: true,
          ignoreBlocker: true,
        })
      }
    />
  );
}

export const Route = createFileRoute('/reservas/recibir')({
  component: () => (
    <PantallaReservas volver="/reservas/recibir" escribe>
      {(acceso) => <RecibirEnSede key={acceso.sede.sedeId} acceso={acceso} />}
    </PantallaReservas>
  ),
});

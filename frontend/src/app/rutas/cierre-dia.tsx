import { createFileRoute, Link } from '@tanstack/react-router';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { PaginaCierre } from '@/funcionalidades/cierre-dia';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCheckIn } from '../componentes/enlace-check-in';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { useAvisarAlSalir } from '../navegacion/use-avisar-al-salir';

const PREGUNTA = 'Marcaste reservas que no llegaron y no has cerrado el día. ¿Salir sin cerrar?';

/** Quien supervisa ve todas las cajas; los demás, la suya. */
function enlaceCaja(permisos: AccesoListo['sede']['permisos']) {
  if (!permisos.includes('folios.gestionar')) return null;
  const supervisa = permisos.includes('caja.supervisar');
  return {
    nota: supervisa ? '' : 'Si una es tuya, ciérrala en Caja.',
    enlace: (
      <Link to="/caja" className={clasesEnlaceSecundario}>
        {supervisa ? 'Ir a Caja' : 'Ir a mi caja'}
      </Link>
    ),
  };
}

function CierreDeSede({ sede }: Pick<AccesoListo, 'sede'>) {
  const alPendiente = useAvisarAlSalir('cierre', PREGUNTA);
  return (
    <PaginaCierre
      sede={sede}
      alPendiente={alPendiente}
      enlaceSiLlego={(reserva) => (
        <EnlaceCheckIn reserva={reserva} paso="hacer" texto="Sí llegó" deCierre />
      )}
      enlaceCuenta={
        sede.permisos.includes('folios.gestionar')
          ? (reserva, alCheckOut) => <EnlaceCuenta {...{ reserva, alCheckOut }} deCierre />
          : null
      }
      enlaceCaja={enlaceCaja(sede.permisos)}
      enlaceInicio={
        <Link to="/" className={clasesEnlaceSecundario}>
          Ir a Inicio
        </Link>
      }
    />
  );
}

function RutaCierre() {
  return (
    <PantallaTrabajo volver="/cierre-dia">
      {({ sede }) => <CierreDeSede key={sede.sedeId} sede={sede} />}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/cierre-dia')({ component: RutaCierre });

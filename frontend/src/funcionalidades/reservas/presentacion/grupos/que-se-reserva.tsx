import { Tarjeta } from '@/compartido/ui/tarjeta';

import { SeccionFechas } from '../seccion-fechas';
import { SeccionPlan } from '../seccion-plan';
import { type EnlacesDeVenta, SeccionHabitaciones } from './seccion-habitaciones';
import type { VentaDeGrupo } from './use-vender-grupo';

/** Fechas, habitaciones y plan. Lo apartado ya tiene sus fechas. */
export function QueSeReserva({
  grupo,
  ...enlaces
}: EnlacesDeVenta & { readonly grupo: VentaDeGrupo }) {
  const { borrador, errores, venta, cambiar } = grupo;
  return (
    <Tarjeta
      aria-label={grupo.lote ? 'Habitaciones' : 'Fechas y habitaciones'}
      className="space-y-8"
    >
      {grupo.lote ? null : (
        <SeccionFechas
          titulo="¿Cuándo?"
          escritas={borrador}
          errores={errores}
          hoy={venta.hoy}
          alCambiar={cambiar}
          alSalir={grupo.revisarFechas}
        />
      )}
      <SeccionHabitaciones
        grupo={grupo}
        enlaceHabitaciones={enlaces.enlaceHabitaciones}
        enlaceTarifas={enlaces.enlaceTarifas}
        enlaceUnaSola={enlaces.enlaceUnaSola}
      />
      <SeccionPlan
        cotizacion={venta.base}
        habitacion={venta.perdidas.length > 0 ? null : venta.suma}
        plan={borrador.plan}
        ayuda="Uno para todas. Elige las habitaciones para ver cuánto valen con cada plan."
        error={errores.plan}
        alCambiar={cambiar}
      />
    </Tarjeta>
  );
}

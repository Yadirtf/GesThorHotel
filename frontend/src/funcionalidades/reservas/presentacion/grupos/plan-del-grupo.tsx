import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { SeccionPlan } from '../seccion-plan';
import type { VentaDeGrupo } from './use-vender-grupo';

/** Con qué plan se cobran todas. Va después de quién responde: su empresa puede tener una tarifa de convenio. */
export function PlanDelGrupo({
  grupo: { borrador, venta, errores, cambiar },
}: {
  readonly grupo: VentaDeGrupo;
}) {
  if (venta.cotizaciones.buscandoConvenio) {
    return <CargandoFichas etiqueta="Buscando su tarifa de convenio" cantidad={1} />;
  }
  const hayPlanes = (venta.base?.planes.length ?? 0) > 0 || borrador.plan !== null;
  if (!hayPlanes || venta.lineas.length === 0) return null;
  return (
    <Tarjeta aria-label="Plan">
      <SeccionPlan
        cotizacion={venta.base}
        habitacion={venta.perdidas.length > 0 ? null : venta.suma}
        plan={borrador.plan}
        ayuda="Uno para todas. Elige las habitaciones para ver cuánto valen con cada plan."
        error={errores.plan}
        alCambiar={({ plan }) => {
          cambiar({ plan, planElegido: true });
        }}
      />
    </Tarjeta>
  );
}

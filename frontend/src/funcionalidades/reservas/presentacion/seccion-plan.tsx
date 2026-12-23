import { Aviso } from '@/compartido/ui/aviso';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { OpcionesDetalladas } from '@/compartido/ui/opciones-detalladas';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Borrador } from '../dominio/borrador';
import { conPlan, ofrecibles, planPerdido, type TipoOfrecible } from '../dominio/cotizacion';
import type { PlanOfrecido } from '../dominio/planes';
import type { Cotizacion } from '../dominio/reserva';

const NORMAL = 'normal';

/** Con qué plan se cobra, comparando el total de cada uno. Si la sede no tiene planes, no aparece. */
export function SeccionPlan({
  cotizacion,
  habitacion,
  plan,
  error,
  alCambiar,
}: {
  readonly cotizacion: Cotizacion | null;
  /** Hasta elegirla no hay total que comparar. */
  readonly habitacion: TipoOfrecible | null;
  readonly plan: PlanOfrecido | null;
  readonly error: string | undefined;
  readonly alCambiar: (cambio: Pick<Borrador, 'plan'>) => void;
}) {
  if (!cotizacion || ofrecibles(cotizacion).length === 0) return null;
  const { planes } = cotizacion;
  if (planes.length === 0 && !plan) return null;
  const perdido = planPerdido(cotizacion, plan);
  const totalCon = (elegido: PlanOfrecido | null) => {
    const cotizada = habitacion && conPlan(habitacion, elegido);
    return cotizada ? textoDinero(cotizada.total) : undefined;
  };
  return (
    <SeccionFormulario titulo="¿Con qué plan?">
      {perdido ? (
        <Aviso tono="advertencia" titulo={`Ya no puedes ofrecer el plan ${perdido.nombre}`}>
          Elige otro plan o la tarifa normal, y dile el total nuevo.
        </Aviso>
      ) : null}
      <OpcionesDetalladas
        titulo="Planes disponibles"
        tituloOculto
        error={error}
        elegida={perdido ? null : (plan?.planId ?? NORMAL)}
        alElegir={(valor) => {
          alCambiar({ plan: planes.find(({ planId }) => planId === valor) ?? null });
        }}
        opciones={[
          { valor: NORMAL, titulo: 'Tarifa normal', dato: totalCon(null) },
          ...planes.map((p) => ({
            valor: p.planId,
            titulo: p.nombre,
            detalle: p.noReembolsable
              ? 'Si cancela, paga el 20\u00a0% aunque avise con tiempo'
              : undefined,
            dato: totalCon(p),
          })),
        ]}
      />
    </SeccionFormulario>
  );
}

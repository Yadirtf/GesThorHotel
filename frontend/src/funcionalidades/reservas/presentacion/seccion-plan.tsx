import type { Dinero } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { OpcionesDetalladas } from '@/compartido/ui/opciones-detalladas';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Borrador } from '../dominio/borrador';
import { conPlan, ofrecibles, planPerdido, type TipoOfrecible } from '../dominio/cotizacion';
import type { PlanOfrecido } from '../dominio/planes';
import type { Cotizacion } from '../dominio/reserva';

/** Una habitación, o la suma de las de un grupo. */
type Vendible = Pick<TipoOfrecible, 'total' | 'planes'>;
const NORMAL = 'normal';

function textoDiferencia(total: Dinero, normal: Dinero): string {
  if (total.esIgualA(normal)) return 'Vale lo mismo';
  return total.esMayorQue(normal)
    ? `${textoDinero(total.restar(normal))} más`
    : `${textoDinero(normal.restar(total))} menos`;
}

/** Cuánto vale con ese plan y cuánto cambia frente a la tarifa normal. */
function precioCon(plan: PlanOfrecido, habitacion: Vendible | null, normal: Vendible | null) {
  const cotizada = habitacion && conPlan(habitacion, plan);
  if (!cotizada || !normal) return {};
  return {
    dato: textoDinero(cotizada.total),
    detalleDato: textoDiferencia(cotizada.total, normal.total),
  };
}

/** De quién es el convenio y qué pasa si cancela. */
const detalleDe = ({ convenio, noReembolsable }: PlanOfrecido) =>
  [
    ...(convenio ? ['Tarifa de convenio de esa empresa'] : []),
    ...(noReembolsable ? ['Si cancela, paga el 20\u00a0% aunque avise con tiempo'] : []),
  ].join('. ') || undefined;

/** Con qué plan se cobra, comparando el total de cada uno. Si la sede no tiene planes, no aparece. */
export function SeccionPlan({
  cotizacion,
  habitacion,
  plan,
  error,
  ayuda = 'Elige la habitación para ver cuánto vale con cada plan.',
  alCambiar,
}: {
  readonly ayuda?: string;
  readonly cotizacion: Cotizacion | null;
  /** Hasta elegirla no hay total que comparar. */
  readonly habitacion: Vendible | null;
  readonly plan: PlanOfrecido | null;
  readonly error: string | undefined;
  readonly alCambiar: (cambio: Pick<Borrador, 'plan'>) => void;
}) {
  if (!cotizacion || ofrecibles(cotizacion).length === 0) return null;
  const { planes } = cotizacion;
  if (planes.length === 0 && !plan) return null;
  const perdido = planPerdido(cotizacion, plan);
  const normal = habitacion && conPlan(habitacion, null);
  const suyo = planes.find(({ convenio }) => convenio);
  return (
    <SeccionFormulario titulo="¿Con qué plan?">
      {perdido ? (
        <Aviso tono="advertencia" titulo={`Ya no puedes ofrecer el plan ${perdido.nombre}`}>
          Elige otro plan o la tarifa normal, y dile el total nuevo.
        </Aviso>
      ) : null}
      {suyo && !perdido && plan?.planId !== suyo.planId ? (
        <Aviso tono="info" titulo={`Esta empresa tiene tarifa de convenio: ${suyo.nombre}`} />
      ) : null}
      <OpcionesDetalladas
        titulo="Planes disponibles"
        tituloOculto
        {...(habitacion ? {} : { ayuda })}
        error={error}
        elegida={perdido ? null : (plan?.planId ?? NORMAL)}
        alElegir={(valor) => {
          alCambiar({ plan: planes.find(({ planId }) => planId === valor) ?? null });
        }}
        opciones={[
          {
            valor: NORMAL,
            titulo: 'Tarifa normal',
            dato: normal ? textoDinero(normal.total) : undefined,
          },
          // La de su empresa, de primera: es la que esperan.
          ...planes
            .toSorted((a, b) => Number(b.convenio) - Number(a.convenio))
            .map((p) => ({
              valor: p.planId,
              titulo: p.nombre,
              detalle: detalleDe(p),
              ...precioCon(p, habitacion, normal),
            })),
        ]}
      />
    </SeccionFormulario>
  );
}

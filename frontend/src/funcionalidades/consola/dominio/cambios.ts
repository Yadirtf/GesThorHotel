import { type CodigoModulo, cotizarPlan, type Oferta, type PlanOferta } from '@gesthor/catalogo';
import type { Dinero } from '@gesthor/dominio';

/** Un precio que se mueve. null: antes no había, o ahora no hay. */
export interface CambioPrecio {
  readonly antes: Dinero | null;
  readonly ahora: Dinero | null;
}

export type DetalleCambio =
  | { readonly que: 'nombre' | 'frase'; readonly antes: string; readonly ahora: string }
  | ({ readonly que: 'precioHabitacion' | 'minimoSede' } & CambioPrecio)
  | {
      readonly que: 'modulos';
      readonly suma: readonly CodigoModulo[];
      readonly quita: readonly CodigoModulo[];
    }
  | { readonly que: 'recomendado'; readonly ahora: boolean };

export type Cambio =
  | { readonly tipo: 'nuevo' | 'sale'; readonly plan: PlanOferta }
  | {
      readonly tipo: 'cambia';
      readonly plan: PlanOferta;
      readonly detalles: readonly DetalleCambio[];
    }
  | ({ readonly tipo: 'suelto'; readonly modulo: CodigoModulo } & CambioPrecio)
  | { readonly tipo: 'orden' };

/** Qué verá distinto el público al publicar. Sin nada publicado, todo es nuevo. */
export function compararOfertas(publicada: Oferta | null, borrador: Oferta): readonly Cambio[] {
  const antes = publicada?.planes ?? [];
  const planes = borrador.planes.flatMap((plan): Cambio[] => {
    const previo = antes.find((p) => p.planId === plan.planId);
    if (!previo) return [{ tipo: 'nuevo', plan }];
    const detalles = compararPlanes(previo, plan);
    return detalles.length > 0 ? [{ tipo: 'cambia', plan, detalles }] : [];
  });
  const salen = antes
    .filter((p) => !borrador.planes.some((n) => n.planId === p.planId))
    .map((plan): Cambio => ({ tipo: 'sale', plan }));
  return [
    ...planes,
    ...salen,
    ...compararSueltos(publicada, borrador),
    ...(mismoOrden(antes, borrador.planes) ? [] : [{ tipo: 'orden' as const }]),
  ];
}

function compararPlanes(antes: PlanOferta, ahora: PlanOferta): readonly DetalleCambio[] {
  const suma = ahora.modulos.filter((m) => !antes.modulos.includes(m));
  const quita = antes.modulos.filter((m) => !ahora.modulos.includes(m));
  return [
    ...(['nombre', 'frase'] as const)
      .filter((que) => antes[que] !== ahora[que])
      .map((que) => ({ que, antes: antes[que], ahora: ahora[que] })),
    ...(['precioHabitacion', 'minimoSede'] as const)
      .filter((que) => !antes[que].esIgualA(ahora[que]))
      .map((que) => ({ que, antes: antes[que], ahora: ahora[que] })),
    ...(suma.length + quita.length > 0 ? [{ que: 'modulos' as const, suma, quita }] : []),
    ...(antes.recomendado === ahora.recomendado
      ? []
      : [{ que: 'recomendado' as const, ahora: ahora.recomendado }]),
  ];
}

function compararSueltos(publicada: Oferta | null, { sueltos, catalogo }: Oferta): Cambio[] {
  const precioEn = (lista: Oferta['sueltos'], codigo: CodigoModulo) =>
    lista.find((s) => s.modulo === codigo)?.precio ?? null;
  return catalogo.modulos.flatMap(({ codigo }) => {
    const antes = precioEn(publicada?.sueltos ?? [], codigo);
    const ahora = precioEn(sueltos, codigo);
    const igual = antes === null || ahora === null ? antes === ahora : antes.esIgualA(ahora);
    return igual ? [] : [{ tipo: 'suelto', modulo: codigo, antes, ahora }];
  });
}

/** Solo entre los que estaban y siguen: agregar o quitar uno no es reordenar. */
function mismoOrden(antes: readonly PlanOferta[], ahora: readonly PlanOferta[]): boolean {
  const ids = (unos: readonly PlanOferta[], otros: readonly PlanOferta[]) =>
    unos.filter((p) => otros.some((o) => o.planId === p.planId)).map((p) => p.planId);
  return ids(antes, ahora).join() === ids(ahora, antes).join();
}

/** Más de la mitad, hacia arriba o hacia abajo: suele ser un cero de más o de menos. */
export function esSalto({ antes, ahora }: CambioPrecio): boolean {
  if (antes === null || ahora === null) return false;
  const diferencia = ahora.centavos - antes.centavos;
  return (diferencia < 0n ? -diferencia : diferencia) * 2n > antes.centavos;
}

/** Cuánto pagaría al mes, con IVA, un hotel de una sede. Cuenta también lo que está en camino. */
export function ejemploAlMes(oferta: Oferta, planId: string, habitaciones: number): Dinero {
  const plan = { planId, sedes: [{ habitaciones, modulos: [] }] };
  const cotizacion = cotizarPlan(oferta, plan, { conLoQueViene: true });
  if (!cotizacion.ok) throw new Error(cotizacion.error.mensaje);
  return cotizacion.valor.total;
}

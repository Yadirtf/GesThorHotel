import type { PlanOferta } from '@gesthor/catalogo';
import { useMemo, useState } from 'react';

import { planPorDefecto } from '../dominio/eleccion';
import type { OfertaVigente } from '../dominio/oferta-vigente';
import { escribirPlanEnUrl, leerPlanDeUrl } from '../dominio/plan-en-url';
import {
  agregarSede,
  ajustarAlPlan,
  cambiarModulo,
  cotizarEscrito,
  escribirHabitaciones,
  leerHabitaciones,
  pedidoDe,
  type PlanEscrito,
  quitarSede,
} from '../dominio/plan-escrito';

/** Lo que viaja en la dirección. */
export interface PlanEnDireccion {
  readonly con?: string;
  readonly plan?: string;
}

/** El plan que se va armando. Cada cambio queda en la dirección para no perderse. */
export function usePlan(
  oferta: OfertaVigente,
  porDefecto: PlanOferta,
  inicial: string | undefined,
  alCambiar: (nuevo: PlanEnDireccion) => void,
) {
  const [estado, setEstado] = useState(() => ({
    planId: porDefecto.planId,
    plan: leerPlanDeUrl(oferta, porDefecto, inicial),
  }));
  const [antes, setAntes] = useState<{
    plan: PlanEscrito;
    clave: number;
    habitaciones: number | null;
  } | null>(null);
  const { plan } = estado;
  const elegido = planPorDefecto(oferta, estado.planId) ?? porDefecto;
  const resultado = useMemo(() => cotizarEscrito(oferta, elegido, plan), [oferta, elegido, plan]);
  const poner = (nuevo: PlanEscrito, con = elegido.planId) => {
    setEstado({ planId: con, plan: nuevo });
    setAntes(null);
    const escrito = escribirPlanEnUrl(nuevo);
    alCambiar({ con, ...(escrito === undefined ? {} : { plan: escrito }) });
  };
  return {
    oferta,
    /** Lo que se pide pagar: null mientras falte algo. */
    pedido: 'faltan' in resultado ? null : pedidoDe(oferta.numero, elegido.planId, plan),
    elegido,
    plan,
    cotizacion: 'faltan' in resultado ? null : resultado,
    faltan: 'faltan' in resultado ? resultado.faltan : [],
    /** La sede que se acaba de quitar, mientras se puede deshacer. */
    quitada: antes && { clave: antes.clave, habitaciones: antes.habitaciones },
    elegir: (planId: string) => {
      const nuevo = planPorDefecto(oferta, planId) ?? elegido;
      poner(ajustarAlPlan(oferta, nuevo, plan), nuevo.planId);
    },
    escribir: (clave: number, texto: string) => {
      poner(escribirHabitaciones(plan, clave, texto.replace(/\D/g, '').slice(0, 5)));
    },
    agregarSede: () => {
      poner(agregarSede(plan));
    },
    quitarSede: (clave: number) => {
      poner(quitarSede(plan, clave));
      const suyas = plan.find((s) => s.clave === clave)?.habitaciones ?? '';
      setAntes({ plan, clave, habitaciones: leerHabitaciones(suyas) });
    },
    deshacer: () => {
      if (antes) poner(antes.plan);
    },
    cambiarModulo: (cambio: Parameters<typeof cambiarModulo>[3]) => {
      poner(cambiarModulo(oferta, elegido, plan, cambio));
    },
  };
}
export type PlanVivo = ReturnType<typeof usePlan>;

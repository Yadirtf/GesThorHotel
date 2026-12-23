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
import {
  elegirSede,
  faltaDeSedes,
  nombresDeSedes,
  planPara,
  type SedesHotel,
} from '../dominio/sedes-del-plan';
import { useSedesElegidas } from './use-sedes-elegidas';

/** Lo que viaja en la dirección. */
export interface PlanEnDireccion {
  readonly con?: string;
  readonly plan?: string;
}

const enDireccion = (con: string, plan: string | undefined): PlanEnDireccion => ({
  con,
  ...(plan === undefined ? {} : { plan }),
});

interface Estado {
  readonly planId: string;
  /** null: todavía no se ha tocado y empieza según las sedes del hotel, que pueden llegar después. */
  readonly escrito: PlanEscrito | null;
}

/** Cómo estaba el plan antes de quitar una sede. */
interface SedeQuitada {
  readonly plan: PlanEscrito;
  readonly clave: number;
  readonly habitaciones: number | null;
}

/** Cuánto vale el plan o qué le falta, y lo que se pediría pagar. */
function cuentaDelPlan(
  oferta: OfertaVigente,
  elegido: PlanOferta,
  plan: PlanEscrito,
  hotel: SedesHotel,
) {
  const resultado = cotizarEscrito(oferta, elegido, plan);
  if ('faltan' in resultado) {
    return { cotizacion: null, faltan: resultado.faltan, sinSedes: null, pedido: null };
  }
  const sinSedes = faltaDeSedes(plan, hotel);
  return {
    cotizacion: resultado,
    faltan: [],
    /** Con los precios completos, qué falta de las sedes para poder pagar. */
    sinSedes,
    pedido: sinSedes ? null : pedidoDe(oferta.numero, elegido.planId, plan),
  };
}

/** El plan que se va armando. Cada cambio queda en la dirección para no perderse. */
export function usePlan(
  oferta: OfertaVigente,
  porDefecto: PlanOferta,
  inicial: string | undefined,
  hotel: SedesHotel,
  alCambiar: (nuevo: PlanEnDireccion) => void,
) {
  const elegidas = useSedesElegidas();
  const [estado, setEstado] = useState<Estado>(() => ({
    planId: porDefecto.planId,
    escrito: inicial ? elegidas.poner(inicial, leerPlanDeUrl(oferta, porDefecto, inicial)) : null,
  }));
  const [antes, setAntes] = useState<SedeQuitada | null>(null);
  const plan = useMemo(() => planPara(estado.escrito, hotel), [estado.escrito, hotel]);
  const elegido = planPorDefecto(oferta, estado.planId) ?? porDefecto;
  const cuenta = useMemo(
    () => cuentaDelPlan(oferta, elegido, plan, hotel),
    [oferta, elegido, plan, hotel],
  );
  const poner = (nuevo: PlanEscrito, con = elegido.planId) => {
    setEstado({ planId: con, escrito: nuevo });
    setAntes(null);
    alCambiar(enDireccion(con, elegidas.guardar(escribirPlanEnUrl(nuevo), nuevo)));
  };
  return {
    oferta,
    hotel,
    nombres: nombresDeSedes(plan, hotel),
    elegido,
    plan,
    ...cuenta,
    quitada: antes,
    elegir: (planId: string) => {
      const nuevo = planPorDefecto(oferta, planId) ?? elegido;
      poner(ajustarAlPlan(oferta, nuevo, plan), nuevo.planId);
    },
    escribir: (clave: number, texto: string) => {
      poner(escribirHabitaciones(plan, clave, texto.replace(/\D/g, '').slice(0, 5)));
    },
    /** Devuelve cómo quedó, para contarlo. */
    elegirSede: (clave: number, sedeId: string | null) => {
      const nuevo = elegirSede(plan, clave, sedeId, hotel);
      poner(nuevo);
      return nuevo;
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

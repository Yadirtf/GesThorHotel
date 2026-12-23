import { CATALOGO_VIGENTE as CATALOGO } from '@gesthor/catalogo';
import { useMemo, useState } from 'react';

import { escribirPlanEnUrl, leerPlanDeUrl } from '../dominio/plan-en-url';
import {
  agregarSede,
  cambiarModulo,
  cotizarEscrito,
  escribirHabitaciones,
  leerHabitaciones,
  type PlanEscrito,
  quitarSede,
} from '../dominio/plan-escrito';

/** El plan que se va armando. Cada cambio queda en la dirección para no perderse. */
export function usePlan(inicial: string | undefined, alCambiar: (plan?: string) => void) {
  const [plan, setPlan] = useState(() => leerPlanDeUrl(CATALOGO, inicial));
  const [antes, setAntes] = useState<{
    plan: PlanEscrito;
    clave: number;
    habitaciones: number | null;
  } | null>(null);
  const resultado = useMemo(() => cotizarEscrito(CATALOGO, plan), [plan]);
  const poner = (nuevo: PlanEscrito) => {
    setPlan(nuevo);
    setAntes(null);
    alCambiar(escribirPlanEnUrl(nuevo));
  };
  return {
    plan,
    cotizacion: 'faltan' in resultado ? null : resultado,
    faltan: 'faltan' in resultado ? resultado.faltan : [],
    /** La sede que se acaba de quitar, mientras se puede deshacer. */
    quitada: antes && { clave: antes.clave, habitaciones: antes.habitaciones },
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
    cambiarModulo: (cambio: Parameters<typeof cambiarModulo>[2]) => {
      poner(cambiarModulo(CATALOGO, plan, cambio));
    },
  };
}
export type PlanVivo = ReturnType<typeof usePlan>;

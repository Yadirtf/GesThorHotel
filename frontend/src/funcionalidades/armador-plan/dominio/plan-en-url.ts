import { MAXIMO_SEDES, type Oferta, type PlanOferta } from '@gesthor/catalogo';

import { ajustar } from './eleccion';
import { leerHabitaciones, PLAN_VACIO, type PlanEscrito, type SedeEscrita } from './plan-escrito';

// El plan vive en la dirección: recargar, ir al registro y volver o compartir el enlace no lo pierden.
// «20:facturacion-electronica,8» son dos sedes: una de 20 habitaciones con factura y otra de 8.
const ENTRE_SEDES = ',';
const ENTRE_MODULOS = '.';

// De qué sede es cada una no viaja: el enlace se puede compartir.
export function escribirPlanEnUrl(
  plan: readonly Pick<SedeEscrita, 'habitaciones' | 'modulos'>[],
): string | undefined {
  const texto = plan
    .map(({ habitaciones, modulos }) =>
      [
        leerHabitaciones(habitaciones) ?? '',
        ...(modulos.length > 0 ? [modulos.join(ENTRE_MODULOS)] : []),
      ].join(':'),
    )
    .join(ENTRE_SEDES);
  return texto === '' ? undefined : texto;
}

/** La dirección del armador con un plan ya contratado, para cambiarlo sin escribirlo otra vez. */
export const busquedaDePlan = ({
  planId,
  sedes,
}: {
  readonly planId: string;
  readonly sedes: readonly {
    readonly habitaciones: number;
    readonly modulos: readonly string[];
  }[];
}) => {
  const plan = escribirPlanEnUrl(
    sedes.map((s) => ({ habitaciones: String(s.habitaciones), modulos: s.modulos })),
  );
  return { con: planId, ...(plan === undefined ? {} : { plan }) };
};

/** Lo que no se entiende o ya no se vende se descarta sin error: la dirección la puede escribir cualquiera. */
export function leerPlanDeUrl(
  oferta: Oferta,
  elegido: PlanOferta,
  texto: string | undefined,
): PlanEscrito {
  if (!texto) return PLAN_VACIO;
  return texto.split(ENTRE_SEDES, MAXIMO_SEDES).map((sede, clave) => {
    const [habitaciones = '', modulos = ''] = sede.split(':', 2);
    return {
      clave,
      sedeId: null,
      habitaciones: leerHabitaciones(habitaciones)?.toString() ?? '',
      modulos: ajustar(
        oferta,
        elegido,
        modulos.split(ENTRE_MODULOS, oferta.catalogo.modulos.length),
      ),
    };
  });
}

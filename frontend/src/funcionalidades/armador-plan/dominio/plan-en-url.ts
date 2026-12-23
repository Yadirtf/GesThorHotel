import { MAXIMO_SEDES, type Oferta, type PlanOferta } from '@gesthor/catalogo';

import { ajustar } from './eleccion';
import { leerHabitaciones, PLAN_VACIO, type PlanEscrito } from './plan-escrito';

// El plan vive en la dirección: recargar, ir al registro y volver o compartir el enlace no lo pierden.
// «20:facturacion-electronica,8» son dos sedes: una de 20 habitaciones con factura y otra de 8.
const ENTRE_SEDES = ',';
const ENTRE_MODULOS = '.';

export function escribirPlanEnUrl(plan: PlanEscrito): string | undefined {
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
      habitaciones: leerHabitaciones(habitaciones)?.toString() ?? '',
      modulos: ajustar(
        oferta,
        elegido,
        modulos.split(ENTRE_MODULOS, oferta.catalogo.modulos.length),
      ),
    };
  });
}

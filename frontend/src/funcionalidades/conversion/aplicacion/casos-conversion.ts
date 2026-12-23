import type { Paso } from '../dominio/embudo';
import type { PasosContados, ServicioConversion } from './puertos/servicio-conversion';

export interface CasosConversion {
  readonly contar: (paso: Paso) => void;
  readonly consultar: ServicioConversion['consultar'];
}

/** Cada paso cuenta una vez por pestaña, y solo si en ella se vieron los precios: así los escalones se comparan. */
export const crearCasosConversion = (
  servicio: ServicioConversion,
  contados: PasosContados,
): CasosConversion => ({
  contar(paso) {
    if (contados.tiene(paso)) return;
    if (paso !== 'armador-abierto' && !contados.tiene('armador-abierto')) return;
    contados.anotar(paso);
    servicio.sumar(paso);
  },
  consultar: servicio.consultar,
});

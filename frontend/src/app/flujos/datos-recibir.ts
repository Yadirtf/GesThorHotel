import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { conCheckIn, llegadaDe, preparada } from './datos-check-in';
import { CAMBIAR } from './datos-limpieza';
import { DOBLE, FAMILIAR, reservaDe } from './datos-reservas';

// Datos de ejemplo de los flujos de recibir sin reserva (solo pruebas).
export const RECIBIR = '/reservas/recibir';
export const PARA_HOY = 'GET /api/v1/reservas/con-llegada';
export const RECIBIR_YA = 'POST /api/v1/reservas/con-llegada';
export const idDe = (numero: string) => `60000000-0000-4000-8000-000000000${numero}`;

export const paraHoy = (numero: string, cambio: object = {}) => ({
  ...{ habitacionId: idDe(numero), numero, tipoId: DOBLE },
  ...{ estado: 'limpia', lista: true, porSalir: false, ...cambio },
});
export const porLimpiar = (numero: string, cambio: object = {}) =>
  paraHoy(numero, { estado: 'sucia', lista: false, ...cambio });
export const HOTEL = [
  paraHoy('203'),
  paraHoy('204'),
  porLimpiar('205'),
  paraHoy('301', { tipoId: FAMILIAR }),
];

type Habitacion = ReturnType<typeof paraHoy>;

/** La API de verdad: lo que se marca limpio queda listo, y lo recibido se ve en su check-in. */
export function conRecibir(
  habitaciones: readonly Habitacion[] = HOTEL,
  extra: Manejadores = {},
  ...permisos: string[]
): Manejadores {
  let libres = [...habitaciones];
  return {
    ...conCheckIn(preparada({ numero: 1043, llegada: llegadaDe() }), ...permisos),
    [PARA_HOY]: () => exito({ habitaciones: libres }),
    [RECIBIR_YA]: (cuerpo) => {
      const { reservaId, llegadaId } = cuerpo as Record<string, string>;
      return exito(reservaDe({ reservaId, numero: 1043, llegada: llegadaDe({ llegadaId }) }));
    },
    [CAMBIAR]: (_cuerpo, parametros) => {
      libres = libres.map((h) =>
        h.habitacionId === parametros?.['habitacionId']
          ? { ...h, estado: 'limpia', lista: true }
          : h,
      );
      return exito(undefined);
    },
    ...extra,
  };
}

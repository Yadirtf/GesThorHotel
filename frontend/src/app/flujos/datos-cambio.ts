import { exito, sumarDias } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { llegadaDe } from './datos-check-in';
import { idDe, paraHoy, porLimpiar } from './datos-recibir';
import { conReservas, DOBLE, FAMILIAR, HOY, reservaDe } from './datos-reservas';

// Datos de ejemplo de los flujos de cambiar de habitación (solo pruebas).
export const PARA_CAMBIAR = 'GET /api/v1/reservas/{reservaId}/habitacion';
export const CAMBIARLA = 'PUT /api/v1/reservas/{reservaId}/habitacion';
export const RUTA_CAMBIO = `/reservas/${reservaDe().reservaId}/habitacion`;
export const DEJADA = '203';

export const ACTUAL = {
  reserva: reservaDe({
    ...{ huesped: 'Luz Marina Pérez', llegada: llegadaDe() },
    ...{ entrada: sumarDias(HOY, -1), salida: sumarDias(HOY, 3) },
  }),
  version: 3,
  habitacion: { habitacionId: idDe(DEJADA), numero: DEJADA, tipoId: DOBLE },
  libres: [paraHoy('301', { tipoId: FAMILIAR }), paraHoy('204'), porLimpiar('205')],
  tipos: [
    { tipoId: FAMILIAR, nombre: 'Familiar' },
    { tipoId: DOBLE, nombre: 'Doble' },
  ],
};

/** La API de verdad: lo que se cambia se ve al volver a leer. */
export function conCambio(
  cambio: object = {},
  extra: Manejadores = {},
  ...permisos: string[]
): Manejadores {
  let hoy = { ...ACTUAL, ...cambio };
  return {
    ...conReservas(...permisos),
    [PARA_CAMBIAR]: () => exito(hoy),
    [CAMBIARLA]: (cuerpo) => {
      const { habitacionId } = cuerpo as { readonly habitacionId: string };
      const nueva = hoy.libres.find((h) => h.habitacionId === habitacionId);
      if (nueva) {
        const { numero, tipoId } = nueva;
        const libres = hoy.libres.filter((h) => h !== nueva);
        hoy = {
          ...hoy,
          version: hoy.version + 1,
          habitacion: { habitacionId, numero, tipoId },
          libres,
        };
      }
      return exito(hoy.reserva);
    },
    ...extra,
  };
}

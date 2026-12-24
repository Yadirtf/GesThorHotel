import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { LUZ } from './datos-huespedes';
import { conReservas, reservaDe } from './datos-reservas';

// Datos de ejemplo de los flujos del check-in (solo pruebas).
export const PREPARAR = 'GET /api/v1/reservas/{reservaId}/llegada';
export const REGISTRAR_LLEGADA = 'PUT /api/v1/reservas/{reservaId}/llegada';
export const DESHACER = 'POST /api/v1/reservas/{reservaId}/llegada/deshacer';
export const RUTA = `/reservas/${reservaDe().reservaId}/check-in`;
export const LLEGADA = '80000000-0000-4000-8000-000000000001';

export const llegadaDe = (cambio: object = {}) => ({
  ...{ llegadaId: LLEGADA, registradaEn: new Date().toISOString() },
  ...cambio,
});
export const habitacionLista = (cambio: object = {}) => ({
  ...{ habitacionId: '60000000-0000-4000-8000-000000000201', numero: '201' },
  ...{ estado: 'limpia', lista: true, ...cambio },
});
export const OTRA = {
  ...{ habitacionId: '60000000-0000-4000-8000-000000000202', numero: '202', tipo: 'Doble' },
};
type Reserva = Omit<ReturnType<typeof reservaDe>, 'huesped'> & { readonly huesped: string | null };
export const preparada = (reserva: object = {}, cambio: object = {}) => ({
  reserva: reservaDe(reserva) as Reserva,
  ...{ version: 3, huespedId: LUZ as string | null, habitacion: habitacionLista() },
  ...{ otras: [OTRA], hayMas: false, ...cambio },
});

/** La API de verdad: lo que se registra se ve al volver a leer. */
export function conCheckIn(
  inicial: ReturnType<typeof preparada> = preparada(),
  ...permisos: string[]
) {
  let hoy = inicial;
  const propios = {
    [PREPARAR]: () => exito(hoy),
    [REGISTRAR_LLEGADA]: (cuerpo: unknown) => {
      const { llegadaId, huespedId } = cuerpo as Record<'llegadaId' | 'huespedId', string | null>;
      const huesped = huespedId ? 'Luz Marina Pérez' : null;
      const reserva = { ...hoy.reserva, huesped, llegada: llegadaDe({ llegadaId }) };
      hoy = { ...hoy, huespedId, reserva, version: hoy.version + 1 };
      return exito(hoy.reserva);
    },
    [DESHACER]: () => {
      hoy = { ...hoy, reserva: { ...hoy.reserva, llegada: null }, version: hoy.version + 1 };
      return exito(hoy.reserva);
    },
  } satisfies Manejadores;
  return { ...(conReservas(...permisos) as object), ...propios };
}

import type { Detalle, Movimiento } from './actividad';

/** Solo para pruebas: un movimiento con lo que cada una necesite. */
type Parcial = Partial<Omit<Movimiento, 'detalle'>> & { readonly detalle?: Partial<Detalle> };

export function movimientoDe({ detalle, ...resto }: Parcial = {}): Movimiento {
  return {
    id: 'm1',
    ocurridoEn: '2026-12-22T20:05:00.000Z',
    tipo: 'habitaciones.desactivada',
    autor: { miembroId: 'l1', nombre: 'Luis Pérez' },
    sede: 'Centro',
    dispositivo: 'celular',
    ...resto,
    detalle: {
      referencia: null,
      variante: null,
      huespedId: null,
      roles: [],
      campos: [],
      cambios: [],
      ...detalle,
    },
  };
}

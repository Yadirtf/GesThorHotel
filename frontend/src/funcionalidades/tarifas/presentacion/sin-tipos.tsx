import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';

/** Sin tipos de habitación no hay a qué ponerle precio: lo dice y lleva a crearlos. */
export const SinTipos = ({ enlaceHabitaciones }: { readonly enlaceHabitaciones: ReactNode }) => (
  <EstadoVacio
    nivel={1}
    icono="cama"
    titulo="Primero crea tus habitaciones"
    descripcion="El precio se pone por tipo de habitación, y en esta sede todavía no hay ninguno."
    accion={enlaceHabitaciones}
  />
);

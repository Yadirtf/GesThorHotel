import { z } from 'zod';

import { AMENIDADES, CLASES_CAMA, type ClaseCama } from '../dominio/inventario';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
const cantidad = z.number().exactOptional();
const camas = z.object(
  Object.fromEntries(CLASES_CAMA.map((clase) => [clase, cantidad])) as Record<
    ClaseCama,
    typeof cantidad
  >,
);

export const esquemaPiso = z.object({ pisoId: z.string(), nombre: z.string() });

export const esquemaTipo = z.object({
  tipoId: z.string(),
  nombre: z.string(),
  capacidad: z.number(),
  camas,
  amenidades: z.array(z.enum(AMENIDADES)),
});

export const esquemaHabitacion = z.object({
  habitacionId: z.string(),
  numero: z.string(),
  tipoId: z.string(),
  pisoId: z.string().nullable(),
  estado: z.enum(['activa', 'inactiva']),
});

export const esquemaAgregadas = z.object({ habitaciones: z.array(esquemaHabitacion) });

export const esquemaInventario = z.object({
  pisos: z.array(esquemaPiso),
  tipos: z.array(esquemaTipo),
  habitaciones: z.array(esquemaHabitacion),
});

export const esquemaSinCuerpo = z.undefined();

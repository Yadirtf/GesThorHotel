import { useState } from 'react';

import { type ErrorCambio, esDudoso, type HabitacionPosible } from '../../dominio/cambio';
import type { Preparacion } from '../../dominio/llegada';
import { useServicioReservas } from '../contexto-reservas';

/** Pasar la reserva a otra habitación lista, sin salir del check-in. El precio no cambia por eso. */
export function useDarOtra(preparacion: Preparacion, releer: () => Promise<void>) {
  const servicio = useServicioReservas();
  const [enviando, setEnviando] = useState<string | null>(null);
  const [error, setError] = useState<ErrorCambio | null>(null);
  const [dada, setDada] = useState<HabitacionPosible | null>(null);
  const { reserva, version, habitacion } = preparacion;
  return {
    ...{ enviando, error },
    /** La que se acaba de dar, si es la que tiene. */
    dada: dada?.habitacionId === habitacion.habitacionId ? dada : null,
    olvidarError: () => {
      setError(null);
    },
    dar: async (nueva: HabitacionPosible) => {
      setEnviando(nueva.habitacionId);
      setError(null);
      const { reservaId, entrada, salida } = reserva;
      const r = await servicio.cambiar({
        reservaId,
        lugar: { habitacionId: nueva.habitacionId, entrada, salida },
        versionVista: version,
        totalVisto: null,
      });
      await releer();
      setEnviando(null);
      setDada(nueva);
      if (r.ok) return true;
      setError(r.error);
      return false;
    },
  };
}
export const quizaQuedo = (error: ErrorCambio | null): boolean => error !== null && esDudoso(error);

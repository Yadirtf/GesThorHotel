import { useQueryClient } from '@tanstack/react-query';

import type { CambioEstado } from '../dominio/estado-limpieza';
import type { MisTareas } from '../dominio/reparto';
import { useCasosLimpieza } from './contexto-limpieza';
import { type Lectura, useLecturaEnVivo, useOpcionesLectura } from './use-lectura-en-vivo';

/** Por persona: en una tableta compartida nadie ve por un instante lo de quien la usó antes. */
const llave = (sedeId: string, miembroId: string) =>
  ['limpieza', sedeId, 'mis-tareas', miembroId] as const;

export function useMisTareas(sedeId: string, miembroId: string) {
  const { misTareas } = useCasosLimpieza();
  return useLecturaEnVivo(sedeId, useOpcionesLectura(llave(sedeId, miembroId), misTareas));
}

export function useDestinoTareas(sedeId: string, miembroId: string) {
  const casos = useCasosLimpieza();
  const consultas = useQueryClient();
  const queryKey = llave(sedeId, miembroId);
  return {
    enviar: casos.marcarTarea,
    anotar: async ({ habitacionId, nuevo }: CambioEstado) => {
      await consultas.cancelQueries({ queryKey });
      consultas.setQueryData<Lectura<MisTareas>>(queryKey, (previa) =>
        previa?.datos
          ? {
              ...previa,
              datos: {
                ...previa.datos,
                tareas: previa.datos.tareas.map((t) =>
                  t.habitacionId === habitacionId ? { ...t, estado: nuevo } : t,
                ),
              },
            }
          : previa,
      );
      void consultas.invalidateQueries({ queryKey });
    },
    comoEsta: (habitacionId: string) =>
      consultas
        .getQueryData<Lectura<MisTareas>>(queryKey)
        ?.datos?.tareas.find((t) => t.habitacionId === habitacionId)?.estado ?? null,
  };
}

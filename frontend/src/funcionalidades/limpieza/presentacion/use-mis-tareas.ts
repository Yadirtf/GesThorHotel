import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { Marca } from '../dominio/marcas';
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

/** Deja la lista como quedó en la API, sin esperar a leerla otra vez. */
export function useAnotarMarca() {
  const consultas = useQueryClient();
  const { lista } = useCasosLimpieza();
  return useCallback(
    async (marca: Marca) => {
      const { id, sedeId, miembroId, habitacionId, nuevo } = marca;
      await lista.anotar(marca);
      const queryKey = llave(sedeId, miembroId);
      // Una lectura que ya venía en camino la mostraría como antes.
      await consultas.cancelQueries({ queryKey });
      consultas.setQueryData<Lectura<MisTareas>>(queryKey, (previa) =>
        previa?.datos
          ? {
              ...previa,
              datos: {
                ...previa.datos,
                tareas: previa.datos.tareas.map((t) =>
                  t.habitacionId === habitacionId ? { ...t, estado: nuevo, cambioId: id } : t,
                ),
              },
            }
          : previa,
      );
    },
    [consultas, lista],
  );
}

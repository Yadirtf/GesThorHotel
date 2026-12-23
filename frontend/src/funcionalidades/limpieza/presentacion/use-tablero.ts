import { useQueryClient } from '@tanstack/react-query';

import { conEstado } from '../dominio/tablero';
import type { CambioEstado, Tablero } from '../dominio/estado-limpieza';
import { useCasosLimpieza } from './contexto-limpieza';
import { type Lectura, useLecturaEnVivo, useOpcionesLectura } from './use-lectura-en-vivo';

const llave = (sedeId: string) => ['limpieza', sedeId] as const;

export const useLeerTablero = (sedeId: string) =>
  useOpcionesLectura(llave(sedeId), useCasosLimpieza().consultar);

export const useTablero = (sedeId: string) => useLecturaEnVivo(sedeId, useLeerTablero(sedeId));

/** Dónde y cómo se guarda el estado de una habitación, para `useCambiarEstado`. */
export function useDestinoTablero(sedeId: string) {
  const casos = useCasosLimpieza();
  const consultas = useQueryClient();
  const queryKey = llave(sedeId);
  return {
    enviar: casos.cambiar,
    /** Lo que la API acaba de aceptar, sin que una consulta que venía en camino lo pise. */
    anotar: async ({ habitacionId, nuevo }: CambioEstado) => {
      await consultas.cancelQueries({ queryKey });
      consultas.setQueryData<Lectura<Tablero>>(queryKey, (previa) =>
        previa?.datos ? { ...previa, datos: conEstado(previa.datos, habitacionId, nuevo) } : previa,
      );
      void consultas.invalidateQueries({ queryKey });
    },
    comoEsta: (habitacionId: string) =>
      consultas
        .getQueryData<Lectura<Tablero>>(queryKey)
        ?.datos?.habitaciones.find((h) => h.habitacionId === habitacionId)?.estado ?? null,
  };
}

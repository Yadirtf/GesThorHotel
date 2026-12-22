import type { Resultado } from '@gesthor/dominio';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ErrorHuespedes, Huesped } from '../dominio/huespedes';
import { useCasosHuespedes } from './contexto-huespedes';

const claveFicha = (huespedId: string) => ['huespedes', 'ficha', huespedId] as const;
const CLAVE_AUTORIZACION = ['huespedes', 'autorizacion'] as const;

/** Datos personales: al salir de la pantalla no quedan guardados en la app. */
const SIN_GUARDAR = { gcTime: 0, refetchOnMount: 'always' } as const;

export function useHuesped(huespedId: string) {
  const casos = useCasosHuespedes();
  return useQuery({
    queryKey: claveFicha(huespedId),
    queryFn: () => casos.consultar(huespedId),
    ...SIN_GUARDAR,
  });
}

/** El texto que se le lee hoy al huésped, con el contacto del hotel. */
export function useAutorizacion() {
  const casos = useCasosHuespedes();
  return useQuery({
    queryKey: CLAVE_AUTORIZACION,
    queryFn: () => casos.autorizacion(),
    ...SIN_GUARDAR,
  });
}

/** Un cambio a una ficha: deja en pantalla lo que respondió la API, o vuelve a pedirla si la rechazó. */
export function useAccionHuesped<E>(
  accion: (entrada: E) => Promise<Resultado<Huesped, ErrorHuespedes>>,
  huespedId?: string,
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    gcTime: 0,
    onSuccess: (r) => {
      if (r.ok) {
        consultas.setQueryData(claveFicha(r.valor.huespedId), r);
      } else if (r.error.tipo === 'texto-viejo') {
        void consultas.invalidateQueries({ queryKey: CLAVE_AUTORIZACION });
      } else if (huespedId && r.error.tipo === 'rechazado') {
        void consultas.invalidateQueries({ queryKey: claveFicha(huespedId) });
      }
    },
  });
}

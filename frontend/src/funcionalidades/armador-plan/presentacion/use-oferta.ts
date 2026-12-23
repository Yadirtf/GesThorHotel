import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useLectorOferta } from './contexto-armador';

const LLAVE = ['armador-plan', 'oferta'];

/** Lo que se vende. No se vuelve a pedir con la pantalla abierta: el precio no cambia mientras alguien lo mira. */
export function useOferta() {
  const { vigente } = useLectorOferta();
  return useQuery({ queryKey: LLAVE, queryFn: vigente, gcTime: 0, staleTime: Infinity });
}

/** Trae los precios de hoy a la pantalla abierta, cuando el servidor dice que ya son otros. */
export function useActualizarOferta(): () => void {
  const consultas = useQueryClient();
  return () => void consultas.invalidateQueries({ queryKey: LLAVE });
}

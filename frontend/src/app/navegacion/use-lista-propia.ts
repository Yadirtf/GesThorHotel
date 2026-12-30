import { useListaGuardada } from '@/funcionalidades/limpieza';

import { useEquipoCompartido } from './use-equipo-compartido';

/** La lista guardada en este celular; en un equipo del hotel no se muestra la de nadie, aunque quedara una. */
export function useListaPropia(): ReturnType<typeof useListaGuardada> {
  const lista = useListaGuardada();
  return useEquipoCompartido() ? null : lista;
}

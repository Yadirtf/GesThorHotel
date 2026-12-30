import { useListaGuardada } from '@/funcionalidades/limpieza';
import { useSesion } from '@/funcionalidades/sesion';

import { useEquipoCompartido } from './use-equipo-compartido';

/**
 * La lista guardada en este celular. En un equipo del hotel no se muestra la de nadie, aunque quedara una; y con la
 * sesión de otra persona abierta tampoco, aunque aún no se sepa a qué sedes entra.
 */
export function useListaPropia(): ReturnType<typeof useListaGuardada> {
  const lista = useListaGuardada();
  const { sesion } = useSesion();
  const deOtra = lista && sesion.estado === 'activa' && lista.cuenta !== sesion.perfil.correo;
  return useEquipoCompartido() || deOtra ? null : lista;
}

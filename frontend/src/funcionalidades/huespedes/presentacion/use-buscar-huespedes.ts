import { useQuery } from '@tanstack/react-query';

import type { GrupoBusqueda } from '@/compartido/dominio/grupo-busqueda';

import { type Encontrado, type ErrorHuespedes, nombreCompleto } from '../dominio/huespedes';
import { queSeBusca } from '../dominio/que-se-busca';
import { useCasosHuespedes } from './contexto-huespedes';
import { detallesDe } from './textos-huespedes';

function estadoDe(error: ErrorHuespedes): GrupoBusqueda['estado'] {
  if (error.tipo === 'sin-conexion') return 'sin-conexion';
  return error.tipo === 'rechazado' && error.codigo === 'solicitud.limite_cuenta'
    ? 'muy-seguido'
    : 'fallo';
}

const aFila = (h: Encontrado) => ({
  id: h.huespedId,
  titulo: nombreCompleto(h),
  detalles: [detallesDe(h).join(' · ')],
  insignia: h.estado === 'revocada' ? 'Retiró su autorización' : null,
});

/** Huéspedes para el buscador de la barra (#84). Con PIN solo por el número completo: el nombre pide la contraseña. */
export function useBuscarHuespedes(
  texto: string,
  { activo, conPin }: { readonly activo: boolean; readonly conPin: boolean },
): GrupoBusqueda {
  const casos = useCasosHuespedes();
  const que = activo ? queSeBusca(texto) : null;
  const sirve = que === 'numero' || (que === 'nombre' && !conPin);
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['huespedes', 'buscador', texto],
    queryFn: () => (que === 'nombre' ? casos.buscarPorNombre(texto) : casos.buscar(texto)),
    enabled: sirve,
    // Datos personales: al cerrar el buscador no quedan guardados.
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const encontrados = data?.ok ? data.valor : null;
  return {
    estado: !sirve
      ? 'quieto'
      : isFetching || !data
        ? 'cargando'
        : data.ok
          ? 'listo'
          : estadoDe(data.error),
    filas: encontrados?.huespedes.map(aFila) ?? [],
    nota: !encontrados?.hayMas
      ? null
      : que === 'nombre'
        ? 'Hay más. Escribe también el apellido o busca por el documento.'
        : 'Hay más con ese celular. Busca por el documento.',
    reintentar: () => void refetch(),
  };
}

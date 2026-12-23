import { useQuery } from '@tanstack/react-query';

import type { GrupoBusqueda } from '@/compartido/dominio/grupo-busqueda';

import { porNumero } from '../dominio/tablero';
import { ASPECTO } from './textos-limpieza';
import { useLeerTablero } from './use-tablero';

const MAXIMO = 6;

/** Las habitaciones que empiezan así, para el buscador de la barra (#84). Sale del tablero: una sola lectura por sede. */
export function useBuscarHabitaciones(
  sedeId: string,
  texto: string,
  activo: boolean,
): GrupoBusqueda {
  const sirve = activo && texto.trim() !== '';
  const { data, isFetching, refetch } = useQuery({
    ...useLeerTablero(sedeId),
    enabled: sirve,
    staleTime: 20_000,
    refetchOnWindowFocus: false,
  });
  const tablero = data?.tablero;
  const encontradas = sirve && tablero ? porNumero(tablero.habitaciones, texto) : [];
  const conFallo = data?.error?.tipo === 'sin-conexion' ? 'sin-conexion' : 'fallo';
  return {
    estado: !sirve ? 'quieto' : tablero ? 'listo' : isFetching || !data ? 'cargando' : conFallo,
    filas: encontradas.slice(0, MAXIMO).map(({ habitacionId, numero, estado }) => ({
      id: habitacionId,
      titulo: `Habitación ${numero}`,
      detalles: [ASPECTO[estado].texto],
      insignia: null,
    })),
    nota: encontradas.length > MAXIMO ? 'Hay más. Escribe el número completo.' : null,
    reintentar: () => void refetch(),
  };
}

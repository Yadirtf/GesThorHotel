import type { GrupoBusqueda } from '@/compartido/dominio/grupo-busqueda';

import { hoyEnElHotel } from '../dominio/estadia';
import { leerNumero } from '../dominio/numero-reserva';
import type { ErrorBuscar, Reserva } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { textoCancelada } from './textos-cancelar';
import { useReservaPorNumero } from './use-reservas';

/** La primera reserva de una sede. Más de seis cifras es un documento, y cada consulta de más gasta el tope. */
const [DESDE, HASTA] = [1001, 999_999] as const;

const ESTADO: Readonly<Record<ErrorBuscar, GrupoBusqueda['estado']>> = {
  'no-encontrada': 'listo',
  'muy-seguido': 'muy-seguido',
  'sin-conexion': 'sin-conexion',
  'sin-permiso': 'fallo',
  inesperado: 'fallo',
};

const aFila = (reserva: Reserva) => ({
  id: String(reserva.numero),
  titulo: `Reserva ${reserva.numero} · ${reserva.huesped ?? 'Sin datos del huésped'}`,
  detalles: [textoEstadia(reserva, hoyEnElHotel())],
  insignia: reserva.cancelacion
    ? textoCancelada(reserva.cancelacion)
    : reserva.cierre
      ? 'Ya salió'
      : null,
});

/** La reserva con ese número, para el buscador de la barra (#84). */
export function useBuscarReserva(sedeId: string, texto: string, activo: boolean): GrupoBusqueda {
  const leido = activo ? leerNumero(texto) : null;
  const numero = leido !== null && leido >= DESDE && leido <= HASTA ? leido : null;
  const { data, isFetching, refetch } = useReservaPorNumero(sedeId, numero);
  return {
    estado:
      numero === null
        ? 'quieto'
        : isFetching || !data
          ? 'cargando'
          : data.ok
            ? 'listo'
            : ESTADO[data.error],
    filas: numero !== null && data?.ok ? [aFila(data.valor)] : [],
    nota: null,
    reintentar: () => void refetch(),
  };
}

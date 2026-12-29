import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioCambioHabitacion } from '../aplicacion/puertos/servicio-cambio-habitacion';
import type { ErrorDeHabitacion } from '../dominio/cambio-habitacion';
import { aReserva, codigoDe, convertirCon, esquemaReserva } from './leer-reserva';
import { esquemaParaHoy } from './sin-reserva-http';

const esquemaPreparacion = z.object({
  reserva: esquemaReserva,
  version: z.number(),
  habitacion: z.object({ habitacionId: z.string(), numero: z.string(), tipoId: z.string() }),
  libres: esquemaParaHoy.shape.habitaciones,
  tipos: z.array(z.object({ tipoId: z.string(), nombre: z.string() })),
});

const POR_CODIGO: Readonly<Record<string, ErrorDeHabitacion>> = {
  'reserva.habitacion_ocupada': 'ocupada',
  'llegada.habitacion_no_lista': 'no-esta-lista',
  'reserva.habitacion_fuera_de_servicio': 'fuera-de-servicio',
  'reserva.habitacion_no_disponible': 'no-disponible',
  'reserva.no_caben_en_habitacion': 'no-caben',
  'reserva.cambio_entretanto': 'cambio-entretanto',
  'reserva.sale_hoy': 'sale-hoy',
  'reserva.sin_llegada': 'sin-llegada',
  'reserva.ya_salio': 'ya-salio',
  'reserva.ya_termino': 'ya-termino',
  'reserva.ya_cancelada': 'ya-no-activa',
};
const POR_ESTADO: Readonly<Record<number, ErrorDeHabitacion>> = {
  400: 'datos',
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};

/** Lo que no se reconoce queda como inesperado: la app dirá que no sabe si quedó. */
function traducir(error: ErrorHttp): ErrorDeHabitacion {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  return POR_CODIGO[codigoDe(error) ?? ''] ?? POR_ESTADO[error.estado] ?? 'inesperado';
}
const convertir = convertirCon(traducir);
const RUTA = '/api/v1/reservas/{reservaId}/habitacion';

export const crearCambioHabitacionHttp = (cliente: ClienteHttp): ServicioCambioHabitacion => ({
  prepararCambioDeHabitacion: (reservaId) =>
    convertir(
      cliente.obtener(RUTA, esquemaPreparacion, { parametros: { reservaId } }),
      ({ reserva, ...resto }) => ({ ...resto, reserva: aReserva(reserva) }),
    ),
  cambiarDeHabitacion: ({ reservaId, ...pedido }) =>
    convertir(
      cliente.reemplazar(RUTA, pedido, esquemaReserva, { parametros: { reservaId } }),
      aReserva,
    ),
});

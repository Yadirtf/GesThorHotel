import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioLlegadas } from '../aplicacion/puertos/servicio-llegadas';
import { type ErrorLlegada, ESTADOS_HABITACION } from '../dominio/llegada';
import { aReserva, codigoDe, convertirCon, esquemaReserva } from './leer-reserva';

const esquemaPreparacion = z.object({
  reserva: esquemaReserva,
  version: z.number(),
  huespedId: z.string().nullable(),
  habitacion: z.object({
    habitacionId: z.string(),
    numero: z.string(),
    estado: z.enum(ESTADOS_HABITACION).nullable(),
    lista: z.boolean(),
  }),
  otras: z.array(z.object({ habitacionId: z.string(), numero: z.string(), tipo: z.string() })),
  hayMas: z.boolean(),
});

const POR_CODIGO: Readonly<Record<string, ErrorLlegada>> = {
  'llegada.aun_no_es_el_dia': 'aun-no',
  'llegada.fuera_de_fechas': 'ya-paso',
  'llegada.habitacion_no_lista': 'no-esta-lista',
  'llegada.ya_registrada': 'ya-registrada',
  'llegada.deshecha': 'deshecha',
  'llegada.id_en_uso': 'deshecha',
  'llegada.no_registrada': 'cambio-entretanto',
  'llegada.saldo_trasladado': 'saldo-trasladado',
  'llegada.con_noches_quitadas': 'con-noches-quitadas',
  'llegada.plazo_para_deshacer': 'plazo-para-deshacer',
  'reserva.cambio_entretanto': 'cambio-entretanto',
  'reserva.huesped_no_disponible': 'huesped-no-disponible',
  'reserva.ya_salio': 'ya-salio',
  'reserva.ya_termino': 'ya-termino',
  'reserva.ya_cancelada': 'ya-no-activa',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};
const POR_ESTADO: Readonly<Record<number, ErrorLlegada>> = {
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};

/** Lo que no se reconoce queda como inesperado: la app dirá que no sabe si quedó. */
function traducir(error: ErrorHttp): ErrorLlegada {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  return POR_CODIGO[codigoDe(error) ?? ''] ?? POR_ESTADO[error.estado] ?? 'inesperado';
}
const convertir = convertirCon(traducir);
const RUTA = '/api/v1/reservas/{reservaId}/llegada';

export const crearLlegadasHttp = (cliente: ClienteHttp): ServicioLlegadas => ({
  prepararLlegada: (reservaId) =>
    convertir(
      cliente.obtener(RUTA, esquemaPreparacion, { parametros: { reservaId } }),
      ({ reserva, ...resto }) => ({ ...resto, reserva: aReserva(reserva) }),
    ),
  registrarLlegada: ({ reservaId, ...pedido }) =>
    convertir(
      cliente.reemplazar(RUTA, pedido, esquemaReserva, { parametros: { reservaId } }),
      aReserva,
    ),
  deshacerLlegada: ({ reservaId, ...pedido }) =>
    convertir(
      cliente.enviar(`${RUTA}/deshacer`, pedido, esquemaReserva, { parametros: { reservaId } }),
      aReserva,
    ),
});

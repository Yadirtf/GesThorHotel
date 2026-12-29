import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioSinReserva } from '../aplicacion/puertos/servicio-sin-reserva';
import { ESTADOS_HABITACION } from '../dominio/llegada';
import type { ErrorSinReserva } from '../dominio/sin-reserva';
import { aReserva, codigoDe, convertirCon, esquemaReserva } from './leer-reserva';
import { traducirErrorReservas } from './traducir-error-reservas';

export const esquemaParaHoy = z.object({
  habitaciones: z.array(
    z.object({
      habitacionId: z.string(),
      numero: z.string(),
      tipoId: z.string(),
      estado: z.enum(ESTADOS_HABITACION),
      lista: z.boolean(),
      porSalir: z.boolean(),
    }),
  ),
});

/** Los del check-in; los de la venta son los mismos de una reserva. */
const POR_CODIGO: Readonly<Record<string, ErrorSinReserva>> = {
  'llegada.habitacion_no_lista': 'no-esta-lista',
  'llegada.entrada_no_es_hoy': 'ya-amanecio',
  'llegada.deshecha': 'deshecha',
  'llegada.id_en_uso': 'id-en-uso',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};

function traducir(error: ErrorHttp): ErrorSinReserva {
  const propio = POR_CODIGO[codigoDe(error) ?? ''];
  if (propio) return propio;
  if (error.tipo === 'respuesta' && error.estado === 429) return 'muy-seguido';
  const traducido = traducirErrorReservas(error);
  if (traducido.tipo !== 'rechazada') return traducido.tipo;
  return traducido.rechazo === 'incierta' ? 'inesperado' : traducido.rechazo;
}
const convertir = convertirCon(traducir);
const RUTA = '/api/v1/reservas/con-llegada';

export const crearSinReservaHttp = (cliente: ClienteHttp): ServicioSinReserva => ({
  habitacionesParaHoy: ({ entrada, salida }, personas) =>
    convertir(
      cliente.obtener(RUTA, esquemaParaHoy, {
        consulta: { entrada, salida, personas: String(personas) },
      }),
      ({ habitaciones }) => habitaciones,
    ),
  recibirSinReserva: (pedido) =>
    convertir(
      cliente.enviar(RUTA, { ...pedido, totalVisto: pedido.totalVisto.aTexto() }, esquemaReserva),
      aReserva,
    ),
});

import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioReservas } from '../aplicacion/puertos/servicio-reservas';
import type { ErrorCancelar } from '../dominio/cancelacion';
import {
  aReserva,
  convertirCon,
  dinero,
  esquemaMotivo,
  esquemaReserva,
  fecha,
} from './leer-reserva';

const esquemaCosto = z.object({
  gratisHasta: z.object({ fecha: z.string(), hora: z.string() }).nullable(),
  opciones: z.array(z.object({ motivo: esquemaMotivo, penalidad: z.string() })),
});

const POR_CODIGO: Readonly<Record<string, ErrorCancelar>> = {
  'reserva.ya_cancelada': 'ya-no-activa',
  'reserva.penalidad_cambio': 'cobro-cambio',
  'reserva.no_se_puede_cancelar': 'fuera-de-plazo',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};
const POR_ESTADO: Readonly<Record<number, ErrorCancelar>> = {
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};

/** Lo que no se reconoce queda como inesperado: la app dirá que no sabe si quedó. */
function traducir(error: ErrorHttp): ErrorCancelar {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const codigo = cuerpo.success ? cuerpo.data.codigo : undefined;
  return POR_CODIGO[codigo ?? ''] ?? POR_ESTADO[error.estado] ?? 'inesperado';
}
const convertir = convertirCon(traducir);

const RUTA = '/api/v1/reservas/{reservaId}/cancelacion';

export const crearCancelacionesHttp = (
  cliente: ClienteHttp,
): Pick<ServicioReservas, 'porNumero' | 'costoDeCancelar' | 'cancelar'> => ({
  porNumero: (numero) =>
    convertir(
      cliente.obtener('/api/v1/reservas/numero/{numero}', esquemaReserva, {
        parametros: { numero: String(numero) },
      }),
      aReserva,
    ),
  costoDeCancelar: (reservaId) =>
    convertir(
      cliente.obtener(RUTA, esquemaCosto, { parametros: { reservaId } }),
      ({ gratisHasta, opciones }) => ({
        gratisHasta: gratisHasta && { fecha: fecha(gratisHasta.fecha), hora: gratisHasta.hora },
        opciones: opciones.map((o) => ({ motivo: o.motivo, penalidad: dinero(o.penalidad) })),
      }),
    ),
  cancelar: ({ reservaId, motivo, penalidadVista }) =>
    convertir(
      cliente.enviar(RUTA, { motivo, penalidadVista: penalidadVista.aTexto() }, esquemaReserva, {
        parametros: { reservaId },
      }),
      aReserva,
    ),
});

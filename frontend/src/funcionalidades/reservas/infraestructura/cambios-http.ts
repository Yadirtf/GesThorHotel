import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioReservas } from '../aplicacion/puertos/servicio-reservas';
import type { ErrorCambio } from '../dominio/cambio';
import { aReserva, convertirCon, dinero, esquemaReserva, fecha } from './leer-reserva';

const esquemaCotizacion = z.object({
  totalAntes: z.string(),
  total: z.string(),
  agregadas: z.number(),
  quitadas: z.number(),
  otroTipo: z.boolean(),
  cancelarCuesta: z.boolean(),
  gratisHasta: z.object({ fecha: z.string(), hora: z.string() }).nullable(),
});

const POR_CODIGO: Readonly<Record<string, ErrorCambio>> = {
  'reserva.cambio_entretanto': 'cambio-entretanto',
  'reserva.precio_cambio': 'precio-cambio',
  'reserva.habitacion_ocupada': 'ocupada',
  'reserva.habitacion_no_disponible': 'no-disponible',
  'reserva.habitacion_fuera_de_servicio': 'fuera-de-servicio',
  'reserva.no_caben_en_habitacion': 'no-caben',
  'reserva.no_se_puede_mover': 'ya-empezo',
  'reserva.ya_llego': 'ya-empezo',
  'reserva.ya_termino': 'ya-termino',
  'reserva.ya_salio': 'ya-salio',
  'reserva.ya_cancelada': 'ya-no-activa',
  'reserva.quitar_noches_cuesta': 'quitar-cuesta',
  'reserva.plan_archivado': 'plan-archivado',
  'reserva.estancia_minima': 'estancia-minima',
  'reserva.sede_inactiva': 'sede-inactiva',
  'estadia.sin_precio': 'sin-precio',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};
const POR_ESTADO: Readonly<Record<number, ErrorCambio>> = {
  400: 'fechas',
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};

/** Lo que no se reconoce queda como inesperado: la app dirá que no sabe si quedó. */
function traducir(error: ErrorHttp): ErrorCambio {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const codigo = cuerpo.success ? cuerpo.data.codigo : undefined;
  return POR_CODIGO[codigo ?? ''] ?? POR_ESTADO[error.estado] ?? 'inesperado';
}
const convertir = convertirCon(traducir);

export const crearCambiosHttp = (
  cliente: ClienteHttp,
): Pick<ServicioReservas, 'cotizarCambio' | 'cambiar'> => ({
  cotizarCambio: (reservaId, { habitacionId, entrada, salida }) =>
    convertir(
      cliente.obtener('/api/v1/reservas/{reservaId}/cambio', esquemaCotizacion, {
        parametros: { reservaId },
        consulta: { habitacionId, entrada, salida },
      }),
      ({ totalAntes, total, gratisHasta, ...resto }) => ({
        ...resto,
        totalAntes: dinero(totalAntes),
        total: dinero(total),
        gratisHasta: gratisHasta && { fecha: fecha(gratisHasta.fecha), hora: gratisHasta.hora },
      }),
    ),
  cambiar: ({ reservaId, lugar: { habitacionId, entrada, salida }, versionVista, totalVisto }) =>
    convertir(
      cliente.reemplazar(
        '/api/v1/reservas/{reservaId}/estadia',
        { habitacionId, entrada, salida, versionVista, totalVisto: totalVisto?.aTexto() ?? null },
        esquemaReserva,
        { parametros: { reservaId } },
      ),
      aReserva,
    ),
});

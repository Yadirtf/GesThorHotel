import { exito, fallo, type Resultado } from '@gesthor/dominio';
import type { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioFolios } from '../aplicacion/puertos/servicio-folios';
import type { ErrorAnotar, ErrorVer, Folio } from '../dominio/folio';
import { aFolio, DatoIlegible, esquemaFolio } from './leer-folio';

const POR_ESTADO: Readonly<Record<number, ErrorVer>> = {
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};
const POR_CODIGO: Readonly<Record<string, ErrorAnotar>> = {
  'folio.saldo_cambio': 'saldo-cambio',
  'folio.pago_mayor_al_saldo': 'pago-mayor',
  'folio.no_admite_consumos': 'no-admite-consumos',
  'folio.id_en_uso': 'id-en-uso',
  'folio.lleno': 'llena',
  'folio.ya_anulado': 'ya-anulado',
  'folio.anular_pide_autorizacion': 'pide-autorizacion',
  'folio.es_anulacion': 'ya-anulado',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};

function alVer(error: ErrorHttp): ErrorVer {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  return (error.tipo === 'respuesta' && POR_ESTADO[error.estado]) || 'inesperado';
}

/** Lo que no se reconoce queda como inesperado: la app dirá que no sabe si quedó. */
function alAnotar(error: ErrorHttp): ErrorAnotar {
  if (error.tipo !== 'respuesta') return alVer(error);
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const conocido = cuerpo.success ? POR_CODIGO[cuerpo.data.codigo ?? ''] : undefined;
  return conocido ?? (error.estado === 400 ? 'datos' : alVer(error));
}

const convertir = async <E>(
  respuesta: Promise<Resultado<z.infer<typeof esquemaFolio>, ErrorHttp>>,
  traducir: (error: ErrorHttp) => E,
): Promise<Resultado<Folio, E>> => {
  const r = await respuesta;
  if (!r.ok) return fallo(traducir(r.error));
  try {
    return exito(aFolio(r.valor));
  } catch (error) {
    if (error instanceof DatoIlegible) return fallo(traducir({ tipo: 'formato' }));
    throw error;
  }
};

const RUTA = '/api/v1/reservas/{reservaId}/folio';

export const crearServicioFoliosHttp = (cliente: ClienteHttp): ServicioFolios => ({
  ver: (reservaId) =>
    convertir(cliente.obtener(RUTA, esquemaFolio, { parametros: { reservaId } }), alVer),
  cargarConsumo: ({ reservaId, monto, ...pedido }) =>
    convertir(
      cliente.enviar(`${RUTA}/consumos`, { ...pedido, monto: monto.aTexto() }, esquemaFolio, {
        parametros: { reservaId },
      }),
      alAnotar,
    ),
  registrarPago: ({ reservaId, monto, saldoVisto, ...pedido }) =>
    convertir(
      cliente.enviar(
        `${RUTA}/pagos`,
        { ...pedido, monto: monto.aTexto(), saldoVisto: saldoVisto.aTexto() },
        esquemaFolio,
        { parametros: { reservaId } },
      ),
      alAnotar,
    ),
  anular: ({ reservaId, movimientoId, tipo, motivo }) =>
    convertir(
      cliente.enviar(
        tipo === 'consumo'
          ? `${RUTA}/consumos/{movimientoId}/anulacion`
          : `${RUTA}/pagos/{movimientoId}/anulacion`,
        { motivo },
        esquemaFolio,
        { parametros: { reservaId, movimientoId } },
      ),
      alAnotar,
    ),
});

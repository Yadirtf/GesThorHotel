import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioFolios } from '../aplicacion/puertos/servicio-folios';
import { aFolio, esquemaFolio } from './leer-folio';
import { alAnotar, leer } from './traducir-folios';

const RUTA = '/api/v1/reservas/{reservaId}/salida';

/** El check-out, irse antes y deshacerlo (#102): la respuesta es la cuenta como quedó. */
export const crearSalidasHttp = (
  cliente: ClienteHttp,
): Pick<ServicioFolios, 'salir' | 'salirAntes' | 'reabrir'> => ({
  salir: ({ movimientoId: salidaId, reservaId }) =>
    leer(
      cliente.reemplazar(RUTA, { salidaId }, esquemaFolio, { parametros: { reservaId } }),
      aFolio,
      alAnotar,
    ),
  salirAntes: ({ reservaId, salida, totalVisto, versionVista }) =>
    leer(
      cliente.reemplazar(
        `${RUTA}/anticipada`,
        { salida, totalVisto: totalVisto.aTexto(), versionVista },
        esquemaFolio,
        { parametros: { reservaId } },
      ),
      aFolio,
      alAnotar,
    ),
  reabrir: ({ movimientoId: salidaId, reservaId, motivo }) =>
    leer(
      cliente.enviar(`${RUTA}/deshacer`, { salidaId, motivo }, esquemaFolio, {
        parametros: { reservaId },
      }),
      aFolio,
      alAnotar,
    ),
});

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioFolios } from '../aplicacion/puertos/servicio-folios';
import { aFolio, aSinAnticipo, esquemaFolio, esquemaSinAnticipo } from './leer-folio';
import { aTraslados, esquemaTraslados } from './leer-traslados';
import { crearSalidasHttp } from './salidas-http';
import { alAnotar, alVer, leer } from './traducir-folios';

const RUTA = '/api/v1/reservas/{reservaId}/folio';

const deEmpresa = (
  cliente: ClienteHttp,
): Pick<ServicioFolios, 'verTraslados' | 'pasarAEmpresa' | 'deshacerTraslado'> => ({
  verTraslados: (reservaId) =>
    leer(
      cliente.obtener(`${RUTA}/traslados`, esquemaTraslados, { parametros: { reservaId } }),
      aTraslados,
      alVer,
    ),
  pasarAEmpresa: ({ movimientoId, reservaId, cuenta, companiaId, saldoVisto }) =>
    leer(
      cliente.enviar(
        `${RUTA}/traslados`,
        { trasladoId: movimientoId, cuenta, companiaId, saldoVisto: saldoVisto.aTexto() },
        esquemaFolio,
        { parametros: { reservaId } },
      ),
      aFolio,
      alAnotar,
    ),
  deshacerTraslado: ({ movimientoId, reservaId, motivo }) =>
    leer(
      cliente.enviar(`${RUTA}/traslados/{trasladoId}/anulacion`, { motivo }, esquemaFolio, {
        parametros: { reservaId, trasladoId: movimientoId },
      }),
      aFolio,
      alAnotar,
    ),
});

const repartir =
  (cliente: ClienteHttp): ServicioFolios['repartir'] =>
  ({ reservaId, versionVista, cargos }) =>
    leer(
      cliente.enviar(
        `${RUTA}/repartos`,
        {
          versionVista,
          cargos: cargos.map(({ consumoId, porcentajes }) => ({
            consumoId,
            porcentajes: [...porcentajes],
          })),
        },
        esquemaFolio,
        { parametros: { reservaId } },
      ),
      aFolio,
      alAnotar,
    );

export const crearServicioFoliosHttp = (cliente: ClienteHttp): ServicioFolios => ({
  ver: (reservaId) =>
    leer(cliente.obtener(RUTA, esquemaFolio, { parametros: { reservaId } }), aFolio, alVer),
  sinAnticipo: () =>
    leer(cliente.obtener('/api/v1/folios/sin-garantia', esquemaSinAnticipo), aSinAnticipo, alVer),
  cargarConsumo: ({ reservaId, monto, ...pedido }) =>
    leer(
      cliente.enviar(`${RUTA}/consumos`, { ...pedido, monto: monto.aTexto() }, esquemaFolio, {
        parametros: { reservaId },
      }),
      aFolio,
      alAnotar,
    ),
  registrarPago: ({ reservaId, monto, saldoVisto, cuenta, ...pedido }) =>
    leer(
      cliente.enviar(
        `${RUTA}/pagos`,
        {
          ...pedido,
          ...{ monto: monto.aTexto(), saldoVisto: saldoVisto.aTexto() },
          // La API anterior no lo conoce; sin él es la 1.
          ...(cuenta === 1 ? {} : { cuenta }),
        },
        esquemaFolio,
        { parametros: { reservaId } },
      ),
      aFolio,
      alAnotar,
    ),
  registrarDevolucion: ({ reservaId, monto, aFavorVisto, ...pedido }) =>
    leer(
      cliente.enviar(
        `${RUTA}/devoluciones`,
        { ...pedido, monto: monto.aTexto(), aFavorVisto: aFavorVisto.aTexto() },
        esquemaFolio,
        { parametros: { reservaId } },
      ),
      aFolio,
      alAnotar,
    ),
  repartir: repartir(cliente),
  ...deEmpresa(cliente),
  ...crearSalidasHttp(cliente),
  anular: ({ reservaId, movimientoId, tipo, motivo }) =>
    leer(
      cliente.enviar(
        tipo === 'consumo'
          ? `${RUTA}/consumos/{movimientoId}/anulacion`
          : `${RUTA}/pagos/{movimientoId}/anulacion`,
        { motivo },
        esquemaFolio,
        { parametros: { reservaId, movimientoId } },
      ),
      aFolio,
      alAnotar,
    ),
});

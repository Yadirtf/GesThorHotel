import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioFolios } from '../aplicacion/puertos/servicio-folios';
import type { ErrorAnotar, ErrorVer } from '../dominio/folio';
import { DatoIlegible } from './leer-datos';
import { aFolio, aSinAnticipo, esquemaFolio, esquemaSinAnticipo } from './leer-folio';
import { aTraslados, esquemaTraslados } from './leer-traslados';

const POR_ESTADO: Readonly<Record<number, ErrorVer>> = {
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};
const POR_CODIGO: Readonly<Record<string, ErrorAnotar>> = {
  'folio.saldo_cambio': 'saldo-cambio',
  'folio.pago_mayor_al_saldo': 'pago-mayor',
  'folio.a_favor_cambio': 'a-favor-cambio',
  'folio.devolucion_mayor_a_favor': 'devolucion-mayor',
  'folio.no_admite_consumos': 'no-admite-consumos',
  'folio.id_en_uso': 'id-en-uso',
  'folio.aun_puede_cambiar': 'aun-puede-cambiar',
  'folio.sin_empresa': 'sin-empresa',
  'folio.empresa_distinta': 'empresa-distinta',
  'folio.empresa_archivada': 'empresa-archivada',
  'folio.empresa_sin_credito': 'empresa-sin-credito',
  'folio.cupo_excedido': 'cupo-excedido',
  'folio.nada_por_pasar': 'nada-por-pasar',
  'folio.traslado_pagado': 'traslado-pagado',
  'folio.deshacer_traslado': 'deshacer-traslado',
  'folio.lleno': 'llena',
  'folio.ya_anulado': 'ya-anulado',
  'folio.reparto_tope': 'reparto-tope',
  'folio.reparto_cambio': 'reparto-cambio',
  'folio.reparto_deja_a_favor': 'reparto-a-favor',
  'folio.movimiento_no_encontrado': 'no-encontrada',
  'folio.anular_pide_autorizacion': 'pide-autorizacion',
  'folio.devolver_pide_autorizacion': 'pide-autorizacion',
  'folio.es_anulacion': 'ya-anulado',
  'folio.caja_cerrada': 'caja-cerrada',
  'folio.anular_propio': 'anular-propio',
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

const leer = async <Crudo, Leido, E>(
  respuesta: Promise<Resultado<Crudo, ErrorHttp>>,
  aDominio: (crudo: Crudo) => Leido,
  traducir: (error: ErrorHttp) => E,
): Promise<Resultado<Leido, E>> => {
  const r = await respuesta;
  if (!r.ok) return fallo(traducir(r.error));
  try {
    return exito(aDominio(r.valor));
  } catch (error) {
    if (error instanceof DatoIlegible) return fallo(traducir({ tipo: 'formato' }));
    throw error;
  }
};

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

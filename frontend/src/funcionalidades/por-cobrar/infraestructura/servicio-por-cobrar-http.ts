import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioPorCobrar } from '../aplicacion/puertos/servicio-por-cobrar';
import {
  aEmpresas,
  aEstado,
  DatoIlegible,
  dinero,
  esquemaEmpresas,
  esquemaEstado,
  esquemaSaldo,
} from './leer-por-cobrar';
import { alAnotar, alVer } from './traducir-error-por-cobrar';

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
const aSaldo = ({ saldoEnSede }: { readonly saldoEnSede: string }) => dinero(saldoEnSede);

const RUTA = '/api/v1/cartera';
const DE_EMPRESA = `${RUTA}/{companiaId}` as const;

export const crearServicioPorCobrarHttp = (cliente: ClienteHttp): ServicioPorCobrar => ({
  empresas: () => leer(cliente.obtener(RUTA, esquemaEmpresas), aEmpresas, alVer),
  estado: (companiaId, cursor) =>
    leer(
      cliente.obtener(DE_EMPRESA, esquemaEstado, {
        parametros: { companiaId },
        ...(cursor ? { consulta: { cursor } } : {}),
      }),
      aEstado,
      alVer,
    ),
  registrar: ({ movimientoId, companiaId, monto, saldoVisto, por }) =>
    leer(
      cliente.enviar(
        `${DE_EMPRESA}/pagos`,
        { ...por, pagoId: movimientoId, monto: monto.aTexto(), saldoVisto: saldoVisto.aTexto() },
        esquemaSaldo,
        { parametros: { companiaId } },
      ),
      aSaldo,
      alAnotar,
    ),
  anular: ({ movimientoId, companiaId, motivo }) =>
    leer(
      cliente.enviar(`${DE_EMPRESA}/pagos/{pagoId}/anulacion`, { motivo }, esquemaSaldo, {
        parametros: { companiaId, pagoId: movimientoId },
      }),
      aSaldo,
      alAnotar,
    ),
});

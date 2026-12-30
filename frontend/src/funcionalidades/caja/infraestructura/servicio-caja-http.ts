import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioCaja } from '../aplicacion/puertos/servicio-caja';
import type { ErrorCaja } from '../dominio/caja';
import {
  aCierre,
  aMiCaja,
  aTurno,
  DatoIlegible,
  esquemaCierre,
  esquemaMiCaja,
  esquemaTurno,
  esquemaTurnos,
} from './leer-caja';
import { crearServicioInformeCajaHttp } from './servicio-informe-caja-http';

const POR_CODIGO: Readonly<Record<string, ErrorCaja>> = {
  'caja.ya_abierta': 'ya-abierta',
  'caja.id_en_uso': 'id-en-uso',
  'caja.ya_cerrada': 'ya-cerrada',
};
const POR_ESTADO: Readonly<Record<number, ErrorCaja>> = {
  400: 'datos',
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};

function traducir(error: ErrorHttp): ErrorCaja {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo !== 'respuesta') return 'inesperado';
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const conocido = cuerpo.success ? POR_CODIGO[cuerpo.data.codigo ?? ''] : undefined;
  return conocido ?? POR_ESTADO[error.estado] ?? 'inesperado';
}

const leer = async <Crudo, Leido>(
  respuesta: Promise<Resultado<Crudo, ErrorHttp>>,
  aDominio: (crudo: Crudo) => Leido,
): Promise<Resultado<Leido, ErrorCaja>> => {
  const r = await respuesta;
  if (!r.ok) return fallo(traducir(r.error));
  try {
    return exito(aDominio(r.valor));
  } catch (error) {
    if (error instanceof DatoIlegible) return fallo('inesperado');
    throw error;
  }
};

const TURNOS = '/api/v1/caja/turnos';

export const crearServicioCajaHttp = (cliente: ClienteHttp): ServicioCaja => ({
  mia: () => leer(cliente.obtener('/api/v1/caja', esquemaMiCaja), aMiCaja),
  abrir: ({ turnoId, base }) =>
    leer(cliente.enviar(TURNOS, { turnoId, base: base.aTexto() }, esquemaMiCaja), aMiCaja),
  cerrar: ({ turnoId, contado, diferencias }) =>
    leer(
      cliente.enviar(
        `${TURNOS}/{turnoId}/cierre`,
        {
          contado: {
            efectivo: contado.efectivo.aTexto(),
            tarjeta: contado.tarjeta.aTexto(),
            nequi: contado.nequi.aTexto(),
            transferencia: contado.transferencia.aTexto(),
          },
          diferencias: diferencias.map(({ medio, valor, motivo }) => ({
            medio,
            valor: valor.aTexto(),
            motivo,
          })),
        },
        esquemaCierre,
        { parametros: { turnoId } },
      ),
      aCierre,
    ),
  turno: (turnoId) =>
    leer(cliente.obtener(`${TURNOS}/{turnoId}`, esquemaTurno, { parametros: { turnoId } }), aTurno),
  turnos: (consulta) =>
    leer(cliente.obtener(TURNOS, esquemaTurnos, { consulta }), ({ turnos, siguiente }) => ({
      turnos: turnos.map(aTurno),
      siguiente,
    })),
  informe: crearServicioInformeCajaHttp(cliente),
});

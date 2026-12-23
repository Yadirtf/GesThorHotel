import { Dinero, exito, fallo, leerFecha, type Resultado } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioFolios } from '../aplicacion/puertos/servicio-folios';
import { type ErrorAnotar, type ErrorVer, type Folio, MEDIOS } from '../dominio/folio';

const esquemaFolio = z.object({
  noches: z.array(z.object({ fecha: z.string(), precio: z.string() })),
  penalidad: z.string().nullable(),
  movimientos: z.array(
    z.object({
      id: z.string(),
      tipo: z.enum(['consumo', 'pago']),
      monto: z.string(),
      concepto: z.string().nullable(),
      medio: z.enum(MEDIOS).nullable(),
      registradoEn: z.string(),
    }),
  ),
  totales: z.object({ alojamiento: z.string(), consumos: z.string(), pagos: z.string() }),
  saldo: z.string(),
  admiteConsumos: z.boolean(),
});

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otra cuenta. */
class DatoIlegible extends Error {}
function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}
function fecha(texto: string) {
  const leida = leerFecha(texto);
  if (!leida) throw new DatoIlegible();
  return leida;
}
function instante(texto: string): Date {
  const leido = new Date(texto);
  if (Number.isNaN(leido.getTime())) throw new DatoIlegible();
  return leido;
}

const aFolio = (f: z.infer<typeof esquemaFolio>): Folio => ({
  noches: f.noches.map((n) => ({ fecha: fecha(n.fecha), precio: dinero(n.precio) })),
  penalidad: f.penalidad === null ? null : dinero(f.penalidad),
  movimientos: f.movimientos.map((m) => ({
    ...m,
    monto: dinero(m.monto),
    registradoEn: instante(m.registradoEn),
  })),
  alojamiento: dinero(f.totales.alojamiento),
  consumos: dinero(f.totales.consumos),
  pagos: dinero(f.totales.pagos),
  saldo: dinero(f.saldo),
  admiteConsumos: f.admiteConsumos,
});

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
});

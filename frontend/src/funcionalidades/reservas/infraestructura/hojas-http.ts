import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioHojas } from '../aplicacion/puertos/servicio-hojas';
import { type ErrorHoja, type Firma, type HojaDeLlegada, IMPIDEN_FIRMAR } from '../dominio/hoja';
import { codigoDe, convertirCon, fecha } from './leer-reserva';

const esquemaHoja = z.object({
  version: z.string(),
  sede: z.string(),
  huesped: z.string(),
  habitacion: z.string(),
  llegada: z.string(),
  salida: z.string(),
  texto: z.string(),
});
const esquemaEstado = z.object({
  llegadaId: z.string(),
  porFirmar: z.object({ hoja: esquemaHoja, huella: z.string() }).nullable(),
  impide: z.enum(IMPIDEN_FIRMAR).nullable(),
  firmada: z.object({ en: z.string(), seVe: z.boolean() }).nullable(),
});
const esquemaFirmada = z.object({ en: z.string() });
const esquemaVista = z.object({
  hoja: esquemaHoja,
  firma: z.discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('trazo'), trazos: z.array(z.array(z.number())) }),
    z.object({ tipo: z.literal('nombre'), nombre: z.string() }),
  ]),
  en: z.string(),
});

const aHoja = ({ llegada, salida, ...h }: z.infer<typeof esquemaHoja>): HojaDeLlegada => ({
  ...{ sede: h.sede, huesped: h.huesped, habitacion: h.habitacion, texto: h.texto },
  ...{ llegada: fecha(llegada), salida: fecha(salida) },
});
const paraMandar = (firma: Firma) =>
  firma.tipo === 'nombre'
    ? firma
    : { tipo: firma.tipo, trazos: firma.trazos.map((trazo) => [...trazo]) };

const POR_CODIGO: Readonly<Record<string, ErrorHoja>> = {
  'firma.trazo_vacio': 'no-se-lee',
  'firma.trazo_invalido': 'no-se-lee',
  'firma.nombre_invalido': 'no-se-lee',
  'firma.ya_registrada': 'ya-firmada',
  'firma.hoja_cambio': 'hoja-cambio',
  'firma.falta_huesped': 'hoja-cambio',
  'firma.sin_autorizacion': 'sin-autorizacion',
  'firma.texto_no_la_cubre': 'falta-permiso',
  'firma.no_disponible': 'no-disponible',
  'llegada.no_registrada': 'deshecha',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};
const POR_ESTADO: Readonly<Record<number, ErrorHoja>> = {
  400: 'no-se-lee',
  403: 'sin-permiso',
  404: 'no-encontrada',
  429: 'muy-seguido',
};

/** Lo que no se reconoce queda como inesperado: la app dirá que no sabe si quedó. */
function traducir(error: ErrorHttp): ErrorHoja {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  return POR_CODIGO[codigoDe(error) ?? ''] ?? POR_ESTADO[error.estado] ?? 'inesperado';
}
const convertir = convertirCon(traducir);
const RUTA = '/api/v1/reservas/{reservaId}/llegada';

export const crearHojasHttp = (cliente: ClienteHttp): ServicioHojas => ({
  consultarHoja: (reservaId) =>
    convertir(
      cliente.obtener(`${RUTA}/hoja`, esquemaEstado, { parametros: { reservaId } }),
      ({ porFirmar, ...estado }) => ({
        ...estado,
        porFirmar: porFirmar && { hoja: aHoja(porFirmar.hoja), huella: porFirmar.huella },
      }),
    ),
  firmarHoja: ({ reservaId, firma, ...pedido }) =>
    convertir(
      cliente.reemplazar(`${RUTA}/firma`, { ...pedido, firma: paraMandar(firma) }, esquemaFirmada, {
        parametros: { reservaId },
      }),
      () => null,
    ),
  verFirma: (reservaId, llegadaId) =>
    convertir(
      cliente.enviar(`${RUTA}/firma/ver`, { llegadaId }, esquemaVista, {
        parametros: { reservaId },
      }),
      ({ hoja, firma, en }) => ({ hoja: aHoja(hoja), firma, en }),
    ),
});

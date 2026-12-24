import { z } from 'zod';
import type { EstadoDeHoja, ImpideFirmar } from '../aplicacion/consultar-hoja';
import type { FirmaVista } from '../aplicacion/ver-firma';
import {
  ALTO_FIRMA,
  ANCHO_FIRMA,
  type Firma,
  LARGO_NOMBRE_ESCRITO,
  MAXIMO_PUNTOS,
  MAXIMO_TRAZOS,
} from '../dominio/firma';

const llegadaId = z.uuid('Falta el identificador').toLowerCase();
const huella = z.string().regex(/^[0-9a-f]{64}$/, 'Falta la hoja que se firmó');
const instante = z.iso.datetime();

const trazos = z
  .array(
    z
      .array(z.int().min(0).max(ANCHO_FIRMA))
      .min(2)
      .max(MAXIMO_PUNTOS * 2),
  )
  .min(1)
  .max(MAXIMO_TRAZOS)
  .describe(
    `Cada trazo es x, y, x, y… en un recuadro de ${ANCHO_FIRMA} por ${ALTO_FIRMA}, con hasta ${MAXIMO_PUNTOS} puntos entre todos. Sin tiempos ni presión`,
  );
const esquemaFirma = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('trazo'), trazos }),
  z.strictObject({
    tipo: z.literal('nombre'),
    nombre: z.string().max(LARGO_NOMBRE_ESCRITO.maximo * 2, 'Escriba su nombre completo'),
  }),
]);

export const esquemaFirmar = z.strictObject({
  llegadaId: llegadaId.describe('La que se miraba. Una firma por llegada: repetirla no la duplica'),
  huella: huella.describe('La de la hoja que se mostró. Si cambió, no se guarda'),
  firma: esquemaFirma,
});
export type CuerpoFirmar = z.output<typeof esquemaFirmar>;

export const esquemaVerFirma = z.strictObject({ llegadaId });
export type CuerpoVerFirma = z.output<typeof esquemaVerFirma>;

const esquemaHoja = z
  .object({
    version: z.string(),
    sede: z.string(),
    huesped: z.string(),
    habitacion: z.string(),
    llegada: z.iso.date().describe('La primera noche que duerme ahí'),
    salida: z.iso.date(),
    texto: z.string().describe('Lo que confirma quien firma. Se muestra tal cual'),
  })
  .meta({ id: 'HojaDeLlegada' });

const IMPIDE = {
  'firma.falta_huesped': 'falta-huesped',
  'firma.sin_autorizacion': 'sin-autorizacion',
  'firma.texto_no_la_cubre': 'falta-permiso',
  'reserva.ya_termino': 'ya-termino',
  'firma.no_disponible': 'no-disponible',
} as const satisfies Record<ImpideFirmar, string>;

export const esquemaEstadoHoja = z
  .object({
    llegadaId: z.uuid(),
    porFirmar: z
      .object({ hoja: esquemaHoja, huella })
      .nullable()
      .describe('null: ya se firmó o algo lo impide'),
    impide: z
      .enum(Object.values(IMPIDE))
      .nullable()
      .describe('Por qué no se firma en pantalla. Nunca impide alojarse'),
    firmada: z
      .object({
        en: instante,
        seVe: z
          .boolean()
          .describe('false: retiró su autorización, o la de ahora no nombra la firma'),
      })
      .nullable(),
  })
  .meta({ id: 'EstadoDeHoja' });
export type RespuestaEstadoHoja = z.output<typeof esquemaEstadoHoja>;

export const esquemaFirmada = z.object({ en: instante }).meta({ id: 'HojaFirmada' });
export type RespuestaFirmada = z.output<typeof esquemaFirmada>;

export const esquemaFirmaVista = z
  .object({ hoja: esquemaHoja, firma: esquemaFirma, en: instante })
  .meta({ id: 'FirmaDeLlegada' });
export type RespuestaFirmaVista = z.output<typeof esquemaFirmaVista>;

export const aEstadoHoja = (e: EstadoDeHoja): RespuestaEstadoHoja => ({
  llegadaId: e.llegadaId,
  porFirmar: e.porFirmar && { hoja: { ...e.porFirmar.hoja }, huella: e.porFirmar.huella },
  impide: e.impide && IMPIDE[e.impide],
  firmada: e.firmada && { en: e.firmada.en.toISOString(), seVe: e.firmada.seVe },
});

export const aFirmaVista = ({ hoja, firma, en }: FirmaVista): RespuestaFirmaVista => ({
  hoja: { ...hoja },
  firma: aFirma(firma),
  en: en.toISOString(),
});

const aFirma = (firma: Firma): RespuestaFirmaVista['firma'] =>
  firma.tipo === 'nombre'
    ? { ...firma }
    : { tipo: 'trazo', trazos: firma.trazos.map((t) => [...t]) };

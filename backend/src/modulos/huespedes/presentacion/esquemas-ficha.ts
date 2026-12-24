import { z } from 'zod';
import type { Ficha } from '../aplicacion/ficha-huesped';
import { CANALES } from '../dominio/autorizacion';
import { cubreCompania } from '../dominio/textos-autorizacion';
import { documentoVisto, estado, version } from './esquemas-huespedes';

/** Cuerpo de PUT /api/v1/huespedes/{id}/compania. null la quita. */
export const esquemaAsociar = z.strictObject({
  companiaId: z.uuid({ error: 'Elige la empresa' }).toLowerCase().nullable(),
  version,
});
export type CuerpoAsociar = z.output<typeof esquemaAsociar>;

export const esquemaHuesped = z
  .object({
    huespedId: z.uuid(),
    nombres: z.string(),
    apellidos: z.string().nullable(),
    telefono: z.string().nullable().meta({ description: 'E.164. null también si está bloqueada' }),
    documento: documentoVisto,
    compania: z
      .object({
        companiaId: z.uuid(),
        nit: z.string().meta({ example: '900373913-4' }),
        razonSocial: z.string(),
        archivada: z.boolean(),
      })
      .nullable()
      .describe('Por cuál empresa o agencia viene. null también si no autorizó guardarla'),
    version: z.int(),
    autorizacion: z.object({
      numero: z.int(),
      estado,
      versionTexto: z.string(),
      cubreCompania: z
        .boolean()
        .describe('Si lo que autorizó incluye su empresa. Si no, hay que leerle el texto nuevo'),
      canal: z.enum(CANALES),
      registradaEn: z.iso.datetime(),
    }),
  })
  .meta({ id: 'Huesped' });
export type RespuestaHuesped = z.output<typeof esquemaHuesped>;

export function aHuesped({ autorizacion, ...ficha }: Ficha): RespuestaHuesped {
  const { numero, decision, versionTexto, canal: medio, registradaEn } = autorizacion;
  return {
    huespedId: ficha.huespedId,
    nombres: ficha.nombres,
    apellidos: ficha.apellidos,
    telefono: ficha.telefono,
    documento: ficha.documento,
    compania: ficha.compania,
    version: ficha.version,
    autorizacion: {
      numero,
      estado: decision,
      versionTexto,
      cubreCompania: cubreCompania(versionTexto),
      canal: medio,
      registradaEn: registradaEn.toISOString(),
    },
  };
}

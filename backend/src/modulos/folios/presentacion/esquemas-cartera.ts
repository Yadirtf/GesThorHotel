import { Dinero } from '@gesthor/dominio';
import { z } from 'zod';
import type { ConsultarCartera } from '../aplicacion/consultar-cartera';
import type { VistaTraslados } from '../aplicacion/consultar-traslados';
import { MAX_CUENTAS } from '../dominio/reparto';
import { MOTIVOS_DE_TRASLADO } from '../dominio/traslado';

export const monto = z.string().regex(/^-?\d{1,16}\.\d{2}$/);
export const cuandoFue = z.iso.datetime();

/** Hasta 12 cifras: lo que cabe en un renglón de la base. */
export const pesosEnteros = (mensaje: string) =>
  z
    .string(mensaje)
    .regex(/^[1-9]\d{0,11}\.00$/, mensaje)
    .transform((texto, ctx) => {
      const leido = Dinero.deTextoNoNegativo(texto);
      if (leido.ok) return leido.valor;
      ctx.addIssue({ code: 'custom', message: leido.error.mensaje });
      return z.NEVER;
    });

export const esquemaTraslado = z.strictObject({
  trasladoId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .describe('Lo genera la app: repetirlo no lo pasa dos veces'),
  cuenta: z
    .int('Elige cuál cuenta pasa')
    .min(1, 'Elige cuál cuenta pasa')
    .max(MAX_CUENTAS, 'Elige cuál cuenta pasa')
    .describe('La que pasa entera. La 1 si la reserva no se dividió'),
  companiaId: z
    .uuid('Elige a qué empresa pasa')
    .toLowerCase()
    .nullable()
    .describe(
      'La de la reserva; null si no se puede ver cuál es. Si no tiene, la elige quien tiene `folios.anular_pagos`',
    ),
  saldoVisto: pesosEnteros('Falta el valor').describe(
    'Lo que le faltaba a esa cuenta en la pantalla. Si ya no es eso, no pasa nada',
  ),
});
export type CuerpoTraslado = z.output<typeof esquemaTraslado>;

export const esquemaDeshacerTraslado = z.strictObject({
  motivo: z.enum(MOTIVOS_DE_TRASLADO, 'Elige por qué lo deshaces'),
});
export type CuerpoDeshacerTraslado = z.output<typeof esquemaDeshacerTraslado>;

export const esquemaTraslados = z
  .object({
    empresa: z
      .object({
        companiaId: z
          .uuid()
          .nullable()
          .describe('null, como su nombre y su NIT: no se puede decir cuál es'),
        ...{ razonSocial: z.string().nullable(), nit: z.string().nullable() },
        archivada: z.boolean(),
        conCredito: z.boolean().describe('Si tiene plazo para pagar después'),
      })
      .nullable()
      .describe('A la que se le factura esta reserva. null: no viene por ninguna'),
    desde: z.iso
      .date()
      .nullable()
      .describe('Sin check-in, desde qué día se puede pasar. null: ya se puede'),
    traslados: z
      .array(
        z.object({
          ...{ id: z.uuid(), cuenta: z.int() },
          ...{ companiaId: z.uuid().nullable(), razonSocial: z.string().nullable() },
          monto: monto.describe('Negativo si deshace a otro'),
          registradoEn: cuandoFue,
          anulacion: z
            .object({ anulaId: z.uuid(), motivo: z.enum(MOTIVOS_DE_TRASLADO) })
            .nullable()
            .describe('El que deshace y por qué. null: es un original'),
        }),
      )
      .describe('Del más antiguo al más nuevo'),
  })
  .meta({ id: 'Traslados' });
export type RespuestaTraslados = z.output<typeof esquemaTraslados>;

export const aRespuestaTraslados = (v: VistaTraslados): RespuestaTraslados => ({
  ...{ empresa: v.empresa, desde: v.desde },
  traslados: v.traslados.map((t) => ({
    ...{ id: t.id, cuenta: t.cuenta, companiaId: t.companiaId, razonSocial: t.razonSocial },
    ...{ monto: t.monto.aTexto(), registradoEn: t.registradoEn.toISOString() },
    anulacion: t.anulacion,
  })),
});

export const esquemaCartera = z
  .object({
    empresas: z
      .array(z.object({ companiaId: z.uuid(), razonSocial: z.string(), saldo: monto }))
      .describe(
        'Las que deben o han debido en las sedes donde puede cobrar, de la que más debe a la que menos',
      ),
    hayMas: z.boolean(),
  })
  .meta({ id: 'Cartera' });
export type RespuestaCartera = z.output<typeof esquemaCartera>;

export const aRespuestaCartera = ({
  empresas,
  hayMas,
}: Awaited<ReturnType<ConsultarCartera['empresas']>>): RespuestaCartera => ({
  empresas: empresas.map((e) => ({ ...e, saldo: e.saldo.aTexto() })),
  hayMas,
});

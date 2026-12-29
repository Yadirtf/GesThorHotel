import { Dinero } from '@gesthor/dominio';
import { z } from 'zod';
import type { ConsultarCartera, EstadoDeCuenta } from '../aplicacion/consultar-cartera';
import type { VistaTraslados } from '../aplicacion/consultar-traslados';
import type { PosicionTraslado } from '../aplicacion/puertos/cartera';
import { MAX_CUENTAS } from '../dominio/reparto';
import { MOTIVOS_DE_TRASLADO } from '../dominio/traslado';

const monto = z.string().regex(/^-?\d{1,16}\.\d{2}$/);
const cuandoFue = z.iso.datetime();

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
  saldoVisto: z
    .string('Falta el valor')
    .regex(/^[1-9]\d{0,12}\.00$/, 'Falta el valor')
    .transform((texto, ctx) => {
      const leido = Dinero.deTextoNoNegativo(texto);
      if (leido.ok) return leido.valor;
      ctx.addIssue({ code: 'custom', message: leido.error.mensaje });
      return z.NEVER;
    })
    .describe('Lo que le faltaba a esa cuenta en la pantalla. Si ya no es eso, no pasa nada'),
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
      .describe('Las que deben en las sedes donde puede cobrar, de la que más debe a la que menos'),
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

export const esquemaEstadoDeCuenta = z
  .object({
    ...{ companiaId: z.uuid(), razonSocial: z.string(), nit: z.string(), archivada: z.boolean() },
    credito: z
      .object({ plazoDias: z.int(), cupo: monto.nullable().describe('null: sin tope') })
      .nullable()
      .describe('null: paga al salir'),
    saldo: monto.describe('Lo que debe en las sedes donde puede cobrar'),
    enOtrasSedes: monto.describe('Lo que debe en las demás. También cuenta para su tope'),
    cuentas: z
      .array(
        z.object({
          ...{ id: z.uuid(), sedeId: z.uuid(), reservaId: z.uuid(), numero: z.int() },
          ...{ entrada: z.iso.date(), salida: z.iso.date(), cuenta: z.int(), monto },
          registradoEn: cuandoFue,
          porQuien: z.string().nullable().describe('Quien la pasó. null: ya no se sabe'),
          deshecho: z
            .object({
              ...{ en: cuandoFue, porQuien: z.string().nullable() },
              motivo: z.enum(MOTIVOS_DE_TRASLADO),
            })
            .nullable()
            .describe('null: no se ha deshecho'),
        }),
      )
      .describe('De la más nueva a la más antigua. Sin quién se alojó'),
    siguiente: z.string().nullable().describe('Se manda como `cursor`. null: no hay más'),
  })
  .meta({ id: 'EstadoDeCuenta' });
export type RespuestaEstadoDeCuenta = z.output<typeof esquemaEstadoDeCuenta>;

export function aRespuestaEstadoDeCuenta(e: EstadoDeCuenta): RespuestaEstadoDeCuenta {
  const { credito, companiaId, razonSocial, nit, archivada } = e.compania;
  const nombreDe = (cuentaId: string) => e.personas.get(cuentaId)?.nombre ?? null;
  return {
    ...{ companiaId, razonSocial, nit, archivada },
    credito: credito && { ...credito, cupo: credito.cupo?.aTexto() ?? null },
    ...{ saldo: e.saldo.aTexto(), enOtrasSedes: e.enOtrasSedes.aTexto() },
    cuentas: e.renglones.map(({ registradoEn, registradoPor, deshecho, ...r }) => ({
      ...{ ...r, monto: r.monto.aTexto(), registradoEn: registradoEn.toISOString() },
      porQuien: nombreDe(registradoPor),
      deshecho: deshecho && {
        ...{ en: deshecho.en.toISOString(), porQuien: nombreDe(deshecho.por) },
        motivo: deshecho.motivo,
      },
    })),
    siguiente: e.siguiente && escribirCursor(e.siguiente),
  };
}

const contenido = z.strictObject({
  e: z.iso.datetime({ precision: 3 }).refine((e) => e >= '2025' && e < '2200'),
  i: z.uuid(),
});
/** Opaco y sin firma: solo dice por dónde seguir, y RLS decide qué se ve (ADR-0016). */
const escribirCursor = ({ registradoEn, id }: PosicionTraslado): string =>
  Buffer.from(JSON.stringify({ e: registradoEn.toISOString(), i: id })).toString('base64url');

export const esquemaConsultaCartera = z.strictObject({
  cursor: z
    .string()
    .max(200)
    .transform((texto, ctx): PosicionTraslado => {
      try {
        const { e, i } = contenido.parse(
          JSON.parse(Buffer.from(texto, 'base64url').toString('utf8')),
        );
        return { registradoEn: new Date(e), id: i };
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Vuelve a cargar la lista' });
        return z.NEVER;
      }
    })
    .optional(),
});
export type ConsultaCartera = z.output<typeof esquemaConsultaCartera>;

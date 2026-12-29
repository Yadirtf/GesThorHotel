import { z } from 'zod';
import type { EstadoDeCuenta, RenglonVisto } from '../aplicacion/consultar-cartera';
import type { PosicionCartera } from '../aplicacion/puertos/cartera';
import { MEDIOS } from '../dominio/movimiento';
import { MOTIVOS_PAGO_COMPANIA, MOTIVOS_RETENCION, RETENCIONES } from '../dominio/pago-compania';
import { MOTIVOS_DE_TRASLADO } from '../dominio/traslado';
import { cuandoFue, monto } from './esquemas-cartera';

const anotado = <M extends string>(motivos: readonly [M, ...M[]]) => ({
  ...{ id: z.uuid(), sedeId: z.uuid(), monto, registradoEn: cuandoFue },
  porQuien: z.string().nullable().describe('Quien lo anotó. null: ya no se sabe'),
  deshecho: z
    .object({
      ...{ en: cuandoFue, porQuien: z.string().nullable() },
      motivo: z.enum(motivos),
    })
    .nullable()
    .describe('null: no se ha deshecho'),
});

const renglon = z.discriminatedUnion('clase', [
  z.object({
    clase: z.literal('cuenta').describe('Una cuenta que se le pasó: sube lo que debe'),
    ...anotado(MOTIVOS_DE_TRASLADO),
    ...{ reservaId: z.uuid(), numero: z.int(), cuenta: z.int() },
    ...{ entrada: z.iso.date(), salida: z.iso.date() },
  }),
  z.object({
    clase: z.literal('pago').describe('Dinero que entregó: baja lo que debe'),
    ...anotado(MOTIVOS_PAGO_COMPANIA),
    medio: z.enum(MEDIOS),
    enTuCaja: z
      .boolean()
      .describe('Lo recibió quien pregunta: anularlo pide `folios.anular_propios`'),
  }),
  z.object({
    clase: z.literal('retencion').describe('Un impuesto que retuvo: baja lo que debe'),
    ...anotado(MOTIVOS_RETENCION),
    retencion: z.enum(RETENCIONES),
  }),
]);

export const esquemaEstadoDeCuenta = z
  .object({
    ...{ companiaId: z.uuid(), razonSocial: z.string(), nit: z.string(), archivada: z.boolean() },
    credito: z
      .object({ plazoDias: z.int(), cupo: monto.nullable().describe('null: sin tope') })
      .nullable()
      .describe('null: paga al salir'),
    saldo: monto.describe('Lo que debe en las sedes donde puede cobrar'),
    saldoEnSede: monto.describe('Lo que debe en la sede donde está: lo más que puede pagar aquí'),
    enOtrasSedes: monto.describe('Lo que debe en las que no ve. También cuenta para su tope'),
    renglones: z.array(renglon).describe('Del más nuevo al más antiguo. Sin quién se alojó'),
    siguiente: z.string().nullable().describe('Se manda como `cursor`. null: no hay más'),
  })
  .meta({ id: 'EstadoDeCuenta' });
export type RespuestaEstadoDeCuenta = z.output<typeof esquemaEstadoDeCuenta>;

export function aRespuestaEstadoDeCuenta(e: EstadoDeCuenta): RespuestaEstadoDeCuenta {
  const { credito, companiaId, razonSocial, nit, archivada } = e.compania;
  return {
    ...{ companiaId, razonSocial, nit, archivada },
    credito: credito && { ...credito, cupo: credito.cupo?.aTexto() ?? null },
    ...{ saldo: e.saldo.aTexto(), saldoEnSede: e.saldoEnSede.aTexto() },
    enOtrasSedes: e.enOtrasSedes.aTexto(),
    renglones: e.renglones.map((r) =>
      aRenglon(r, (cuentaId) => e.personas.get(cuentaId)?.nombre ?? null),
    ),
    siguiente: e.siguiente && escribirCursor(e.siguiente),
  };
}

type Renglon = RespuestaEstadoDeCuenta['renglones'][number];
function aRenglon(r: RenglonVisto, nombreDe: (cuentaId: string) => string | null): Renglon {
  const comun = {
    ...{ id: r.id, sedeId: r.sedeId, monto: r.monto.aTexto() },
    ...{ registradoEn: r.registradoEn.toISOString(), porQuien: nombreDe(r.registradoPor) },
  };
  const deshecho = <M>(d: { readonly en: Date; readonly por: string; readonly motivo: M } | null) =>
    d && { en: d.en.toISOString(), porQuien: nombreDe(d.por), motivo: d.motivo };
  if (r.clase === 'cuenta') {
    const { clase, reservaId, numero, cuenta, entrada, salida } = r;
    const estadia = { reservaId, numero, cuenta, entrada, salida };
    return { ...comun, clase, ...estadia, deshecho: deshecho(r.deshecho) };
  }
  return r.clase === 'pago'
    ? {
        ...comun,
        clase: r.clase,
        medio: r.medio,
        enTuCaja: r.enSuCaja,
        deshecho: deshecho(r.deshecho),
      }
    : { ...comun, clase: r.clase, retencion: r.retencion, deshecho: deshecho(r.deshecho) };
}

const contenido = z.strictObject({
  e: z.iso.datetime({ precision: 3 }).refine((e) => e >= '2025' && e < '2200'),
  i: z.uuid(),
});
/** Opaco y sin firma: solo dice por dónde seguir, y RLS decide qué se ve (ADR-0016). */
const escribirCursor = ({ registradoEn, id }: PosicionCartera): string =>
  Buffer.from(JSON.stringify({ e: registradoEn.toISOString(), i: id })).toString('base64url');

export const esquemaConsultaCartera = z.strictObject({
  cursor: z
    .string()
    .max(200)
    .transform((texto, ctx): PosicionCartera => {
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

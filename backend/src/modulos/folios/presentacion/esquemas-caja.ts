import { Dinero } from '@gesthor/dominio';
import { z } from 'zod';
import type { PaginaTurnos } from '../aplicacion/consultar-caja';
import type { ResultadoCierre } from '../aplicacion/cerrar-caja';
import type { MiCaja, TurnoVisto } from '../aplicacion/vista-caja';
import { type Diferencia, MOTIVOS_DIFERENCIA } from '../dominio/arqueo';
import { MEDIOS } from '../dominio/movimiento';
import { escribirCursor, leerCursor } from './cursor-caja';

const leido = (forma: RegExp, mensaje: string) =>
  z
    .string(mensaje)
    .regex(forma, mensaje)
    .transform((texto, ctx) => {
      const valor = Dinero.deTexto(texto);
      if (valor.ok) return valor.valor;
      ctx.addIssue({ code: 'custom', message: mensaje });
      return z.NEVER;
    });
const CUANTO = 'Escribe cuánto hay en pesos, o 0';
const contado = leido(/^-?(0|[1-9]\d{0,11})\.00$/, CUANTO);

export const esquemaAbrir = z.strictObject({
  turnoId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .describe('Lo genera la app: repetirlo no abre otra caja'),
  base: leido(/^(0|[1-9]\d{0,8})\.00$/, 'Escribe un valor de $ 0 a $ 100.000.000').describe(
    'El efectivo con el que empieza, en pesos enteros',
  ),
});
export type CuerpoAbrir = z.output<typeof esquemaAbrir>;

export const esquemaCierre = z.strictObject({
  contado: z
    .strictObject(
      { efectivo: contado, tarjeta: contado, nequi: contado, transferencia: contado },
      CUANTO,
    )
    .describe('El efectivo con la base incluida. Negativo si por ese medio se devolvió más'),
  diferencias: z
    .array(
      z.strictObject({
        medio: z.enum(MEDIOS, 'Falta el medio de pago'),
        valor: leido(/^-?[1-9]\d{0,12}\.00$/, 'Vuelve a contar la caja'),
        motivo: z.enum(MOTIVOS_DIFERENCIA, 'Elige qué pasó'),
      }),
      'Vuelve a contar la caja',
    )
    .max(MEDIOS.length)
    .refine((lista) => new Set(lista.map((d) => d.medio)).size === lista.length, {
      message: 'Vuelve a contar la caja',
    })
    .describe('Las que respondió el intento anterior, cada una con su motivo. Vacío al empezar'),
});
export type CuerpoCierre = z.output<typeof esquemaCierre>;

export const esquemaConsultaTurnos = z.strictObject({
  estado: z.enum(['abiertas', 'cerradas'], 'Elige abiertas o cerradas'),
  cursor: z
    .string()
    .max(200)
    .transform((texto, ctx) => {
      const posicion = leerCursor(texto);
      if (posicion) return posicion;
      ctx.addIssue({ code: 'custom', message: 'Vuelve a cargar la lista' });
      return z.NEVER;
    })
    .optional(),
});
export type ConsultaTurnos = z.output<typeof esquemaConsultaTurnos>;

const monto = z.string().regex(/^-?\d{1,16}\.\d{2}$/);

export const esquemaMiCaja = z
  .object({
    abierta: z
      .object({ id: z.uuid(), base: monto, abiertaEn: z.iso.datetime() })
      .nullable()
      .describe('null: no tiene la suya abierta en esta sede'),
    otrasAbiertas: z
      .array(z.object({ nombre: z.string().nullable(), abiertaEn: z.iso.datetime() }))
      .describe('Quién más tiene la suya abierta en la sede, de la más antigua a la más nueva'),
  })
  .meta({ id: 'MiCaja' });
export type RespuestaMiCaja = z.output<typeof esquemaMiCaja>;

const medio = z.enum(MEDIOS);
export const esquemaTurno = z
  .object({
    id: z.uuid(),
    persona: z.object({ miembroId: z.uuid(), nombre: z.string() }).nullable(),
    propia: z.boolean().describe('Es la caja de quien pregunta'),
    base: monto,
    abiertaEn: z.iso.datetime(),
    cierre: z
      .object({
        cerradaEn: z.iso.datetime(),
        cerradaPor: z
          .object({ nombre: z.string().nullable() })
          .nullable()
          .describe('null: la cerró su dueño'),
        arqueo: z.array(
          z.object({
            medio,
            esperado: monto.describe('Lo que debía haber al cerrar'),
            contado: monto,
            diferencia: monto.describe('Lo contado menos lo esperado: negativo si faltó'),
            motivo: z.enum(MOTIVOS_DIFERENCIA).nullable(),
            anuladoDespues: monto.describe(
              'Lo que cambió después de cerrar: negativo si se anuló un pago, positivo si se anuló una devolución',
            ),
          }),
        ),
      })
      .nullable()
      .describe('null: sigue abierta, y no se dice cuánto debería haber'),
  })
  .meta({ id: 'TurnoCaja' });
export type RespuestaTurno = z.output<typeof esquemaTurno>;

export const esquemaTurnos = z
  .object({
    turnos: z.array(esquemaTurno).describe('Del más nuevo al más antiguo, de 30 en 30'),
    siguiente: z.string().nullable().describe('null: no hay más'),
  })
  .meta({ id: 'TurnosCaja' });
export type RespuestaTurnos = z.output<typeof esquemaTurnos>;

export const esquemaResultadoCierre = z
  .object({
    turno: esquemaTurno.nullable().describe('Como quedó cerrada. null: no cuadró y sigue abierta'),
    diferencias: z
      .array(z.object({ medio, valor: monto }))
      .describe('Lo contado menos lo que debería haber. Vacío si se cerró'),
  })
  .meta({ id: 'CierreDeCaja' });
export type RespuestaCierre = z.output<typeof esquemaResultadoCierre>;

export const aRespuestaMiCaja = ({ abierta, otrasAbiertas }: MiCaja): RespuestaMiCaja => ({
  abierta: abierta && {
    ...{ id: abierta.id, base: abierta.base.aTexto() },
    abiertaEn: abierta.abiertoEn.toISOString(),
  },
  otrasAbiertas: otrasAbiertas.map((o) => ({
    nombre: o.nombre,
    abiertaEn: o.abiertaEn.toISOString(),
  })),
});

export const aRespuestaTurno = ({ cierre, ...turno }: TurnoVisto): RespuestaTurno => ({
  ...{ id: turno.id, persona: turno.persona, propia: turno.propia, base: turno.base.aTexto() },
  abiertaEn: turno.abiertaEn.toISOString(),
  cierre: cierre && {
    cerradaEn: cierre.cerradaEn.toISOString(),
    cerradaPor: cierre.cerradaPor,
    arqueo: cierre.renglones.map((r) => ({
      ...{ medio: r.medio, motivo: r.motivo },
      esperado: r.esperado.aTexto(),
      contado: r.contado.aTexto(),
      diferencia: r.contado.restar(r.esperado).aTexto(),
      anuladoDespues: r.anuladoDespues.aTexto(),
    })),
  },
});

export const aRespuestaTurnos = ({ turnos, siguiente }: PaginaTurnos): RespuestaTurnos => ({
  turnos: turnos.map(aRespuestaTurno),
  siguiente: siguiente && escribirCursor(siguiente),
});

const aDiferencia = (d: Diferencia) => ({ medio: d.medio, valor: d.valor.aTexto() });
export const aRespuestaCierre = (r: ResultadoCierre): RespuestaCierre =>
  r.cerrada
    ? { turno: aRespuestaTurno(r.turno), diferencias: [] }
    : { turno: null, diferencias: r.diferencias.map(aDiferencia) };

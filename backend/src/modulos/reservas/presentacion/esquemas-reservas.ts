import { z } from 'zod';
import { CONVENIO_SIN_NOMBRE, type VistaReserva } from '../aplicacion/vista-reserva';
import { MOTIVOS } from '../dominio/cancelacion';
import { aGrupoDeReserva, esquemaGrupoDeReserva } from './esquema-grupo-de-reserva';
import { fecha, monto, personas } from './esquemas-disponibilidad';

export const esquemaCrearReserva = z.strictObject({
  reservaId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .describe('Lo genera la app: repetirlo no vende dos veces'),
  tipoId: z.uuid('Elige la habitación').toLowerCase(),
  entrada: fecha,
  salida: fecha,
  personas,
  huespedId: z
    .uuid('Elige al huésped')
    .toLowerCase()
    .nullable()
    .describe('null: se reserva sin sus datos'),
  planId: z
    .uuid('Elige un plan o la tarifa normal')
    .toLowerCase()
    .nullable()
    .default(null)
    .describe('null o sin decirlo: tarifa normal'),
  companiaId: z
    .uuid('Elige la empresa')
    .toLowerCase()
    .nullable()
    .default(null)
    .describe('Por cuál empresa o agencia viene; no admite PIN. null o sin decirlo: por ninguna'),
  habitacionId: z
    .uuid('Elige la habitación')
    .toLowerCase()
    .nullable()
    .default(null)
    .describe(
      'La elegida en el calendario; si no está libre no se asigna otra. null: la primera libre',
    ),
  totalVisto: monto.describe('El que se le dijo a quien llama. Si ya no es ese, no se reserva'),
});
export type CuerpoCrearReserva = z.output<typeof esquemaCrearReserva>;

const motivo = z
  .enum(MOTIVOS)
  .describe('huesped: lo pidió; hotel: error o no puede recibirlo, sin costo; no-show: no llegó');

export const esquemaReserva = z
  .object({
    reservaId: z.uuid(),
    numero: z.int().min(1).describe('El que se dicta por teléfono'),
    entrada: z.iso.date(),
    salida: z.iso.date(),
    personas,
    tipo: z.string(),
    huesped: z
      .string()
      .nullable()
      .describe(
        'Quien se aloja o, si no ha llegado, a nombre de quién está. null: no autorizó sus datos, o retiró el permiso y ya se fue o se canceló',
      ),
    compania: z
      .string()
      .nullable()
      .describe('La empresa o agencia por la que viene; null: ninguna, o se mira con PIN'),
    grupo: esquemaGrupoDeReserva.nullable().describe('null: es una reserva suelta'),
    total: monto,
    plan: z
      .object({ nombre: z.string(), noReembolsable: z.boolean() })
      .nullable()
      .describe('Con el que se vendió; null: tarifa normal'),
    cancelacion: z
      .object({
        motivo,
        penalidad: monto.describe('Lo que corresponde cobrar; no dice si se cobró'),
      })
      .nullable()
      .describe('null: sigue en pie'),
    llegada: z
      .object({ llegadaId: z.uuid(), registradaEn: z.iso.datetime() })
      .nullable()
      .describe('El check-in; null: no ha llegado'),
    cierre: z
      .object({ salidaId: z.uuid(), registradaEn: z.iso.datetime() })
      .nullable()
      .describe('El check-out; null: no se ha ido'),
    cancelable: z.array(motivo).describe('Con qué motivos se puede cancelar hoy'),
  })
  .meta({ id: 'Reserva' });
export type RespuestaReserva = z.output<typeof esquemaReserva>;

export const esquemaPaginaReservas = z.strictObject({
  cursor: z.string().max(64, 'Recarga la página').optional(),
});
export type ConsultaPaginaReservas = z.output<typeof esquemaPaginaReservas>;

export const esquemaReservas = z
  .object({ reservas: z.array(esquemaReserva), siguiente: z.string().nullable() })
  .meta({ id: 'Reservas' });
export type RespuestaReservas = z.output<typeof esquemaReservas>;

/** Con PIN no se ve por cuál empresa viene, ni el nombre de su convenio (ADR-0026): lo pide para que ninguna ruta lo olvide. */
export const aRespuestaReserva = (v: VistaReserva, conPin: boolean): RespuestaReserva => ({
  reservaId: v.reservaId,
  numero: v.numero,
  entrada: v.entrada,
  salida: v.salida,
  personas: v.personas,
  tipo: v.tipo,
  huesped: v.huesped,
  compania: conPin ? null : v.compania,
  grupo: v.grupo && aGrupoDeReserva(v.grupo, conPin),
  total: v.total.aTexto(),
  plan: v.plan && {
    nombre: conPin && v.plan.convenio ? CONVENIO_SIN_NOMBRE : v.plan.nombre,
    noReembolsable: v.plan.noReembolsable,
  },
  cancelacion: v.cancelacion && {
    motivo: v.cancelacion.motivo,
    penalidad: v.cancelacion.penalidad.aTexto(),
  },
  llegada: v.llegada && {
    llegadaId: v.llegada.llegadaId,
    registradaEn: v.llegada.registradaEn.toISOString(),
  },
  cierre: v.cierre && {
    salidaId: v.cierre.salidaId,
    registradaEn: v.cierre.registradaEn.toISOString(),
  },
  cancelable: [...v.cancelable],
});

export const esquemaCancelar = z.strictObject({
  motivo,
  penalidadVista: monto.describe('Lo que se le dijo a quien llama. Si ya no es eso, no se cancela'),
});
export type CuerpoCancelar = z.output<typeof esquemaCancelar>;

export const esquemaCostoCancelar = z
  .object({
    gratisHasta: z
      .object({ fecha: z.iso.date(), hora: z.string() })
      .nullable()
      .describe('Hora del hotel, incluida. null: no hay un límite, mira nuncaGratis'),
    nuncaGratis: z
      .boolean()
      .describe('true: cuesta desde que se reservó. false y sin límite: cancelar nunca cuesta'),
    opciones: z.array(z.object({ motivo, penalidad: monto })),
  })
  .meta({ id: 'CostoDeCancelar' });
export type RespuestaCostoCancelar = z.output<typeof esquemaCostoCancelar>;

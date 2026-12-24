import { z } from 'zod';
import type { GrupoCompleto, GrupoEnLista } from '../aplicacion/consultar-grupos';
import type { VistaGrupo } from '../aplicacion/vista-grupo';
import { MAXIMO_POR_ENVIO } from '../dominio/grupo';
import { fecha, monto, personas } from './esquemas-disponibilidad';
import { esquemaBloqueo } from './esquemas-bloqueos';
import { esquemaGrupoDeReserva } from './esquema-grupo-de-reserva';
import { aRespuestaReserva, esquemaReserva } from './esquemas-reservas';

const TOPE = `Hasta ${MAXIMO_POR_ENVIO} habitaciones por envío. Las demás se agregan después`;

const habitaciones = (minimo: number, mensaje: string) =>
  z
    .array(
      z.strictObject({
        reservaId: z.uuid('Falta el identificador').toLowerCase(),
        tipoId: z.uuid('Elige la habitación').toLowerCase(),
        personas,
      }),
      { error: mensaje },
    )
    .min(minimo, mensaje)
    .max(MAXIMO_POR_ENVIO, TOPE)
    .refine((lista) => new Set(lista.map((h) => h.reservaId)).size === lista.length, {
      error: 'Cada habitación lleva su propio identificador',
    })
    .describe('Una por habitación; el id de cada reserva lo genera la app');

const venta = {
  entrada: fecha,
  salida: fecha,
  planId: z
    .uuid('Elige un plan o la tarifa normal')
    .toLowerCase()
    .nullable()
    .describe('Uno para todas; null: tarifa normal'),
  totalVisto: monto.describe('La suma que se dijo. Si ya no es esa, no se reserva ninguna'),
};

export const esquemaCrearGrupo = z.strictObject({
  grupoId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .describe('Lo genera la app: repetirlo no vende dos veces'),
  responsableId: z
    .uuid('Elige al responsable')
    .toLowerCase()
    .nullable()
    .describe('Un huésped; null: no autorizó sus datos'),
  ...venta,
  habitaciones: habitaciones(2, 'Elige al menos dos habitaciones'),
});
export type CuerpoCrearGrupo = z.output<typeof esquemaCrearGrupo>;

export const esquemaAgregarAlGrupo = z.strictObject({
  ...venta,
  habitaciones: habitaciones(1, 'Elige al menos una habitación'),
  bloqueoId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .optional()
    .describe('Para confirmar lo apartado: salen de ahí, con sus mismas noches, y no de lo libre'),
});
export type CuerpoAgregarAlGrupo = z.output<typeof esquemaAgregarAlGrupo>;

export const esquemaGrupo = z
  .object({
    ...esquemaGrupoDeReserva.shape,
    reservas: z.array(esquemaReserva).describe('Por número, también las canceladas'),
    total: monto.describe('El hospedaje de las que siguen en pie'),
    apartadas: z.array(esquemaBloqueo).describe('Lo que sigue apartado sin vender; no suma'),
  })
  .meta({ id: 'Grupo' });
export type RespuestaGrupo = z.output<typeof esquemaGrupo>;

export const esquemaGrupos = z
  .object({
    grupos: z
      .array(
        z.object({
          ...esquemaGrupoDeReserva.shape,
          entrada: z.iso.date().describe('La primera'),
          salida: z.iso.date().describe('La última'),
          habitaciones: z.int().min(0).describe('Las reservas que siguen en pie'),
          apartadas: z.int().min(0).describe('Las que siguen apartadas sin vender'),
        }),
      )
      .describe('Los que no han terminado; primero el que entra antes'),
    hayMas: z.boolean(),
  })
  .meta({ id: 'Grupos' });
export type RespuestaGrupos = z.output<typeof esquemaGrupos>;

const deGrupo = ({ grupoId, numero, responsable }: VistaGrupo) => ({
  grupoId,
  numero,
  responsable,
});

export const aRespuestaGrupo = (g: GrupoCompleto, conPin: boolean): RespuestaGrupo => ({
  ...deGrupo(g),
  reservas: g.reservas.map((r) => aRespuestaReserva(r, conPin)),
  total: g.total.aTexto(),
  apartadas: g.apartadas.map((b) => ({ ...b, habitaciones: [...b.habitaciones] })),
});

export const aRespuestaGrupos = ({
  grupos,
  hayMas,
}: {
  readonly grupos: readonly GrupoEnLista[];
  readonly hayMas: boolean;
}): RespuestaGrupos => ({
  hayMas,
  grupos: grupos.map(({ entrada, salida, habitaciones: cuantas, apartadas, ...g }) => ({
    ...deGrupo(g),
    ...{ entrada, salida, habitaciones: cuantas, apartadas },
  })),
});

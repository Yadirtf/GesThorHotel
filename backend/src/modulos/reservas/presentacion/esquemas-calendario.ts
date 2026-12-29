import { z } from 'zod';
import type { Calendario } from '../aplicacion/consultar-calendario';
import { MAXIMO_NOCHES_CALENDARIO } from '../dominio/ventana-calendario';
import { aGrupoDeReserva, esquemaGrupoDeReserva } from './esquema-grupo-de-reserva';
import { fecha, personas } from './esquemas-disponibilidad';

const ELIGE_NOCHES = `Elige entre 1 y ${MAXIMO_NOCHES_CALENDARIO} noches`;

export const esquemaVerCalendario = z.strictObject({
  desde: fecha.optional(),
  noches: z
    .string(ELIGE_NOCHES)
    .regex(/^\d{1,2}$/, ELIGE_NOCHES)
    .transform(Number)
    .pipe(z.int().min(1, ELIGE_NOCHES).max(MAXIMO_NOCHES_CALENDARIO, ELIGE_NOCHES))
    .default(14),
});
export type ConsultaCalendario = z.output<typeof esquemaVerCalendario>;

const nombrado = { nombre: z.string() };

export const esquemaCalendario = z
  .object({
    hoy: z.iso.date().describe('El día de hoy en el hotel'),
    desde: z.iso.date(),
    hasta: z.iso.date().describe('Este día ya no está'),
    pisos: z.array(z.object({ pisoId: z.uuid(), ...nombrado })).describe('En orden'),
    tipos: z
      .array(z.object({ tipoId: z.uuid(), ...nombrado, capacidad: z.int().min(1) }))
      .describe('Por nombre'),
    habitaciones: z
      .array(
        z.object({
          habitacionId: z.uuid(),
          numero: z.string(),
          pisoId: z.uuid().nullable(),
          tipoId: z.uuid(),
          estado: z
            .enum(['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'])
            .nullable()
            .describe('Cómo está hoy; null: ya no se vende y solo viene porque tiene reservas'),
          estadias: z.array(
            z.object({
              reservaId: z.uuid(),
              numero: z.int().min(1).describe('El que se dicta por teléfono'),
              huesped: z
                .string()
                .nullable()
                .describe('null: no autorizó sus datos, o retiró el permiso y ya se fue'),
              alojado: z
                .boolean()
                .describe(
                  'Ya se hizo el check-in: solo se le agregan noches o cambia de habitación',
                ),
              habitacionDesde: z.iso
                .date()
                .nullable()
                .describe('Desde qué día está en esta habitación, si antes estuvo en otra'),
              yaSalio: z.boolean().describe('Ya se hizo el check-out: no cambia nada'),
              grupo: esquemaGrupoDeReserva.nullable().describe('null: es una reserva suelta'),
              entrada: z.iso.date(),
              salida: z.iso.date(),
              version: z.int().min(1).describe('Se manda al cambiarla, para no pisar otro cambio'),
              personas,
              tipoVendidoId: z
                .uuid()
                .nullable()
                .describe('El tipo que se le vendió, solo si no es el de la habitación'),
            }),
          ),
          apartadas: z
            .array(
              z.object({
                bloqueoId: z.uuid(),
                grupo: esquemaGrupoDeReserva,
                entrada: z.iso.date(),
                salida: z.iso.date(),
                hasta: z.iso.date().describe('El último día en que sigue apartada'),
              }),
            )
            .describe('Para un grupo, sin vender'),
          dejadas: z
            .array(
              z.object({
                reservaId: z.uuid(),
                desde: z.iso.date(),
                hasta: z.iso.date().describe('El día en que pasó a otra'),
              }),
            )
            .describe('Quien durmió ahí y pasó a otra: su reserva viene en la habitación de ahora'),
        }),
      )
      .describe('Por número, con sus reservas en pie que tocan esos días'),
  })
  .meta({ id: 'Calendario' });
export type RespuestaCalendario = z.output<typeof esquemaCalendario>;

export const aRespuestaCalendario = (c: Calendario, conPin: boolean): RespuestaCalendario => ({
  ...c,
  pisos: [...c.pisos],
  tipos: [...c.tipos],
  habitaciones: c.habitaciones.map((h) => ({
    ...h,
    estadias: h.estadias.map((e) => ({ ...e, grupo: e.grupo && aGrupoDeReserva(e.grupo, conPin) })),
    apartadas: h.apartadas.map((a) => ({ ...a, grupo: aGrupoDeReserva(a.grupo, conPin) })),
    dejadas: [...h.dejadas],
  })),
});

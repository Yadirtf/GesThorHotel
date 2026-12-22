import { z } from 'zod';
import { DISPOSITIVOS } from '../../../compartido/dominio/dispositivo';
import { ROLES_SEDE } from '../../../compartido/dominio/permisos';
import { GRUPOS_EVENTO, TIPOS_EVENTO } from '../../../compartido/dominio/tipos-evento';
import type { PaginaActividad } from '../aplicacion/consultar-actividad';
import { CAMPOS_CAMBIADOS, VARIANTES } from '../dominio/movimiento';
import { escribirCursor, leerCursor } from './cursor';

const fecha = z.string('Elige la fecha').max(10, 'Elige una fecha válida');

export const esquemaConsulta = z.strictObject({
  desde: fecha,
  hasta: fecha,
  miembroId: z.uuid('Elige a alguien del equipo').toLowerCase().optional(),
  grupo: z.enum(GRUPOS_EVENTO, 'Elige un tipo de la lista').optional(),
  cursor: z
    .string('Vuelve a cargar la actividad')
    .max(200, 'Vuelve a cargar la actividad')
    .transform((cursor, contexto) => {
      const posicion = leerCursor(cursor);
      if (posicion) return posicion;
      contexto.addIssue({ code: 'custom', message: 'Vuelve a cargar la actividad' });
      return z.NEVER;
    })
    .optional(),
});
export type ConsultaActividad = z.output<typeof esquemaConsulta>;

const valor = z.string().nullable();

export const esquemaActividad = z
  .object({
    movimientos: z.array(
      z.object({
        id: z.uuid(),
        ocurridoEn: z.iso.datetime(),
        tipo: z.enum([...TIPOS_EVENTO, 'otro']),
        autor: z.object({ miembroId: z.uuid(), nombre: z.string() }).nullable(),
        sede: valor,
        dispositivo: z.enum(DISPOSITIVOS).nullable(),
        detalle: z.object({
          referencia: valor,
          variante: z.enum(VARIANTES).nullable(),
          huespedId: z.uuid().nullable(),
          roles: z.array(z.object({ sede: valor, rol: z.enum(ROLES_SEDE) })),
          campos: z.array(z.string()),
          cambios: z.array(
            z.object({
              campo: z.enum(CAMPOS_CAMBIADOS),
              de: valor.meta({ description: 'Tipo de habitación, si el campo es un precio' }),
              antes: valor,
              despues: valor,
            }),
          ),
        }),
      }),
    ),
    siguiente: valor.meta({ description: 'Cursor de la página siguiente; null si no hay más' }),
  })
  .meta({ id: 'Actividad' });
export type RespuestaActividad = z.output<typeof esquemaActividad>;

export const aRespuesta = ({ movimientos, siguiente }: PaginaActividad): RespuestaActividad => ({
  movimientos: movimientos.map(({ ocurridoEn, detalle, ...m }) => ({
    ...m,
    ocurridoEn: ocurridoEn.toISOString(),
    detalle: {
      ...detalle,
      roles: [...detalle.roles],
      campos: [...detalle.campos],
      cambios: [...detalle.cambios],
    },
  })),
  siguiente: siguiente && escribirCursor(siguiente),
});

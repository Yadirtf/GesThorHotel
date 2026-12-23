import { z } from 'zod';
import {
  CAMPOS_FILA,
  CODIGOS_FALLO,
  type Fallo,
  mensajeDeFallo,
} from '../dominio/errores-importacion';
import { ESTADOS_IMPORTACION, estaDemorada, type Importacion } from '../dominio/importacion';
import { MAXIMO_HABITACIONES } from '../dominio/inventario';

const texto = z
  .string({ error: 'Falta un dato en la fila' })
  .max(200, { error: 'Escribe hasta 200 caracteres' });

/** Cuerpo de POST /api/v1/habitaciones/importaciones: las filas del Excel, que se lee en el dispositivo. */
export const esquemaSolicitarImportacion = z.strictObject({
  importacionId: z.uuid({ error: 'Id inválido' }).toLowerCase(),
  filas: z
    .array(z.strictObject({ numero: texto, tipo: texto, piso: texto.nullable() }))
    .min(1, { error: 'Agrega al menos una habitación' })
    .max(MAXIMO_HABITACIONES, {
      error: `Sube hasta ${MAXIMO_HABITACIONES} habitaciones por archivo`,
    }),
});
export type CuerpoSolicitarImportacion = z.output<typeof esquemaSolicitarImportacion>;

export const esquemaImportacion = z
  .object({
    importacionId: z.uuid(),
    estado: z.enum(ESTADOS_IMPORTACION),
    cuantas: z.int(),
    creadas: z.int().nullable(),
    /** Lleva más de lo normal: se puede volver a subir. */
    demorada: z.boolean(),
    fallos: z.array(
      z.object({
        fila: z.int().nullable(),
        campo: z.enum(CAMPOS_FILA).nullable(),
        codigo: z.enum(CODIGOS_FALLO),
        valor: z.string().nullable(),
        mensaje: z.string(),
      }),
    ),
  })
  .meta({ id: 'HabitacionesImportacion' });
export type RespuestaImportacion = z.output<typeof esquemaImportacion>;

export const esquemaUltimaImportacion = z
  .object({ importacion: esquemaImportacion.nullable() })
  .meta({ id: 'HabitacionesUltimaImportacion' });
export type RespuestaUltimaImportacion = z.output<typeof esquemaUltimaImportacion>;

const aFallo = (f: Fallo) => ({ ...f, mensaje: mensajeDeFallo(f.codigo) });

export const aRespuesta = (i: Importacion, ahora: Date): RespuestaImportacion => ({
  importacionId: i.importacionId,
  estado: i.estado,
  cuantas: i.cuantas,
  creadas: i.creadas,
  demorada: estaDemorada(i, ahora),
  fallos: i.fallos.map(aFallo),
});

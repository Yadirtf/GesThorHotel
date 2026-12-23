import { z } from 'zod';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
export const esquemaImportacion = z.object({
  importacionId: z.string(),
  estado: z.enum(['pendiente', 'lista', 'fallida']),
  cuantas: z.number(),
  creadas: z.number().nullable(),
  demorada: z.boolean(),
  fallos: z.array(
    z.object({
      fila: z.number().nullable(),
      campo: z.enum(['numero', 'tipo', 'piso']).nullable(),
      codigo: z.enum([
        'habitacion.numero_invalido',
        'piso.nombre_invalido',
        'importacion.numero_duplicado',
        'importacion.tipo_desconocido',
        'habitacion.tope_alcanzado',
        'piso.tope_alcanzado',
        'importacion.nombres_parecidos',
        'importacion.vencida',
      ]),
      valor: z.string().nullable(),
      mensaje: z.string(),
    }),
  ),
});

export const esquemaUltima = z.object({ importacion: esquemaImportacion.nullable() });

import { z } from 'zod';

export const fecha = z.string('Elige la fecha').max(10, 'Elige una fecha válida');
export const MAXIMO_PERSONAS = 20;
const ELIGE_PERSONAS = `Elige cuántas personas, entre 1 y ${MAXIMO_PERSONAS}`;
export const personas = z
  .int(ELIGE_PERSONAS)
  .min(1, ELIGE_PERSONAS)
  .max(MAXIMO_PERSONAS, ELIGE_PERSONAS);
/** Un monto viaja como texto decimal exacto. */
export const monto = z.string().regex(/^\d{1,16}\.\d{2}$/, 'Falta el total');

/** En la dirección llegan como texto. */
export const personasEscritas = z
  .string(ELIGE_PERSONAS)
  .regex(/^\d{1,2}$/, ELIGE_PERSONAS)
  .transform(Number)
  .pipe(personas);

/** Las dos fechas o ninguna; en la dirección, las personas llegan como texto. */
export const esquemaCotizar = z
  .strictObject({
    entrada: fecha.optional(),
    salida: fecha.optional(),
    personas: personasEscritas,
    companiaId: z.uuid('Elige la empresa').toLowerCase().optional(),
  })
  .refine((c) => (c.entrada === undefined) === (c.salida === undefined), {
    path: ['salida'],
    message: 'Elige la entrada y la salida',
  });
export type ConsultaCotizar = z.output<typeof esquemaCotizar>;

const noches = { entrada: z.iso.date(), salida: z.iso.date() };

export const esquemaDisponibilidad = z
  .object({
    hoy: z.iso.date().describe('El día de hoy en el hotel'),
    ...noches,
    estanciaMinima: z
      .int()
      .min(2)
      .max(30)
      .nullable()
      .describe('Las noches que hay que reservar para entrar ese día, solo si se pidieron menos'),
    tipos: z.array(
      z.object({
        tipoId: z.uuid(),
        nombre: z.string(),
        capacidad: z.int().min(1),
        libres: z.int().min(0),
        problema: z
          .enum(['no-caben', 'sin-precio'])
          .nullable()
          .describe('Por qué no se puede ofrecer a esas personas, aunque esté libre'),
        total: monto.nullable().describe('null si hay un problema'),
        tramos: z
          .array(z.object({ desde: z.iso.date(), noches: z.int().min(1), precio: monto }))
          .describe('Noches seguidas que valen lo mismo'),
        planes: z
          .array(z.object({ planId: z.uuid(), total: monto }))
          .describe('El total con cada plan; vacío si hay un problema'),
      }),
    ),
    planes: z
      .array(
        z.object({
          planId: z.uuid(),
          nombre: z.string(),
          suplemento: monto.nullable().describe('Lo que suma cada persona, cada noche'),
          descuento: z.int().nullable().describe('Porcentaje que descuenta de la noche'),
          noReembolsable: z.boolean(),
          convenio: z.boolean().describe('Es el de la empresa por la que viene'),
        }),
      )
      .describe('Los que se pueden ofrecer, por nombre'),
    otrasFechas: z
      .array(z.object(noches))
      .describe('Solo si no se puede vender nada: las mismas noches, lo más cerca posible'),
  })
  .meta({ id: 'Disponibilidad' });
export type RespuestaDisponibilidad = z.output<typeof esquemaDisponibilidad>;

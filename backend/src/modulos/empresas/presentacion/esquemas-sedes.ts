import { z } from 'zod';

/** El dominio valida el contenido (largo, lista DIVIPOLA, formato del RNT) y marca el campo; aquí solo la forma. */
const nombre = z.string({ error: 'Escribe el nombre de la sede' }).max(500);
const municipioCodigo = z
  .string({ error: 'Elige el municipio' })
  .regex(/^[0-9]{5}$/, { error: 'Elige el departamento y el municipio de la lista' });
const rnt = z.string({ error: 'El RNT son solo números' }).max(20).nullable();

/** Cuerpo de POST /api/v1/sedes. El id lo genera la app: repetir la petición no crea otra sede. */
export const esquemaCrearSede = z.strictObject({
  sedeId: z.uuid({ error: 'Id de sede inválido' }),
  nombre,
  municipioCodigo,
  rnt: rnt.optional(),
});
export type CuerpoCrearSede = z.output<typeof esquemaCrearSede>;

/** Cuerpo de PATCH /api/v1/sedes/{sedeId}: solo lo que cambia; `rnt: null` lo quita. */
export const esquemaEditarSede = z.strictObject({
  nombre: nombre.optional(),
  municipioCodigo: municipioCodigo.optional(),
  rnt: rnt.optional(),
});
export type CuerpoEditarSede = z.output<typeof esquemaEditarSede>;

export const esquemaSede = z
  .object({
    sedeId: z.uuid(),
    nombre: z.string(),
    /** null en sedes creadas antes de que se pidiera: la pantalla pide elegirlo. */
    municipio: z.object({ codigo: z.string(), nombre: z.string() }).nullable(),
    rnt: z.string().nullable(),
    estado: z.enum(['activa', 'inactiva']),
  })
  .meta({ id: 'Sede' });
export type RespuestaSede = z.output<typeof esquemaSede>;

export const esquemaSedes = z.object({ sedes: z.array(esquemaSede) }).meta({ id: 'Sedes' });
export type RespuestaSedes = z.output<typeof esquemaSedes>;

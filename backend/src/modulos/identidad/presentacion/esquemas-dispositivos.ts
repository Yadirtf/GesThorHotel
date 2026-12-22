import { z } from 'zod';

/** El dominio valida el contenido del nombre; aquí solo la forma. */
export const esquemaInscribirDispositivo = z.strictObject({
  nombre: z.string({ error: 'Escribe un nombre para reconocerlo' }).max(500),
});
export type CuerpoInscribirDispositivo = z.output<typeof esquemaInscribirDispositivo>;

export const esquemaDispositivoInscrito = z
  .object({ id: z.uuid(), venceEn: z.iso.datetime() })
  .meta({ id: 'DispositivoInscrito' });
export type RespuestaDispositivoInscrito = z.output<typeof esquemaDispositivoInscrito>;

export const esquemaDispositivos = z
  .object({
    dispositivos: z.array(
      z.object({
        id: z.uuid(),
        nombre: z.string(),
        creadoEn: z.iso.datetime(),
        venceEn: z.iso.datetime(),
        esEste: z.boolean(),
      }),
    ),
  })
  .meta({ id: 'DispositivosDeSede' });
export type RespuestaDispositivos = z.output<typeof esquemaDispositivos>;

import { z } from 'zod';
import { DIAS_CANCELACION_GRATIS } from '../dominio/politica-sede';

const hora = (mensaje: string) => z.string(mensaje).regex(/^(?:[01]\d|2[0-3]):00$/, mensaje);

const campos = {
  horaEntrada: hora('Elige la hora de check-in'),
  horaSalida: hora('Elige la hora de check-out'),
  diasCancelacionGratis: z
    .literal([...DIAS_CANCELACION_GRATIS], 'Elige hasta cuándo se cancela gratis')
    .nullable()
    .describe('Días antes de la entrada, a la hora de entrada. null: cancelar tarde no cuesta'),
  recibeNinos: z.boolean('Elige si reciben niños'),
  recibeMascotas: z.boolean('Elige si reciben mascotas'),
};

/** `version`: la que tenía a la vista quien guarda; 0 si nadie había guardado ninguna. */
export const esquemaDefinirPoliticas = z.strictObject({
  ...campos,
  version: z.int('Falta la versión').min(0).max(2_147_483_646),
});
export type CuerpoDefinirPoliticas = z.output<typeof esquemaDefinirPoliticas>;

export const esquemaPoliticas = z
  .object({ ...campos, version: z.int().min(0) })
  .meta({ id: 'PoliticasSede' });
export type RespuestaPoliticas = z.output<typeof esquemaPoliticas>;

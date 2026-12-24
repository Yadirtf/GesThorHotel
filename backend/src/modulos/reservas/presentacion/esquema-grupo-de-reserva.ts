import { z } from 'zod';
import type { VistaGrupo } from '../aplicacion/vista-grupo';

/** El grupo al que pertenece una reserva, como se dice en pantalla (#93). */
export const esquemaGrupoDeReserva = z.object({
  grupoId: z.uuid(),
  numero: z.int().min(1).describe('Para nombrarlo si no hay responsable que mostrar'),
  responsable: z
    .string()
    .nullable()
    .describe(
      'La persona o la empresa. null: no autorizó sus datos, o retiró el permiso y ya se fueron o se canceló; con PIN, también si es una empresa',
    ),
});

/** El único lugar donde se arma: con PIN no se ve que responde una empresa (ADR-0026). */
export const aGrupoDeReserva = (
  { grupoId, numero, responsable, deCompania }: VistaGrupo,
  conPin: boolean,
): z.output<typeof esquemaGrupoDeReserva> => ({
  ...{ grupoId, numero },
  responsable: conPin && deCompania ? null : responsable,
});

/** Al crear un grupo y al apartar para uno nuevo (#246). */
export const companiaQueResponde = z
  .uuid('Elige la empresa')
  .toLowerCase()
  .nullable()
  .describe('La empresa o agencia que responde, en lugar de una persona');
export const UNO_SOLO = {
  error: 'Elige una persona o una empresa, no las dos',
  path: ['companiaId'],
};

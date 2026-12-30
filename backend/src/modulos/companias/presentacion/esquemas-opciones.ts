import { z } from 'zod';
import type { CompaniaOfrecida } from '../aplicacion/puertos/companias-breves';
import { esquemaBuscarCompanias } from './esquemas-companias';

/** Cuerpo de POST /api/v1/companias/opciones. Vacío trae las primeras. */
export const esquemaBuscarOpciones = esquemaBuscarCompanias.pick({ texto: true });
export type CuerpoOpciones = z.output<typeof esquemaBuscarOpciones>;

export const esquemaOpciones = z
  .object({
    companias: z.array(
      z
        .object({
          companiaId: z.uuid(),
          nit: z.string().meta({ example: '900373913-4' }),
          razonSocial: z.string(),
        })
        .meta({ id: 'CompaniaOpcion' }),
    ),
    hayMas: z.boolean().describe('Hay más de 10: toca afinar la búsqueda'),
  })
  .meta({ id: 'CompaniasOpciones' });
export type RespuestaOpciones = z.output<typeof esquemaOpciones>;

export const aOpciones = ({
  companias,
  hayMas,
}: {
  readonly companias: readonly CompaniaOfrecida[];
  readonly hayMas: boolean;
}): RespuestaOpciones => ({
  companias: companias.map(({ companiaId, nit, razonSocial }) => ({
    companiaId,
    nit,
    razonSocial,
  })),
  hayMas,
});

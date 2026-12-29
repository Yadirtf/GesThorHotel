import { z } from 'zod';

import { MOTIVOS_DE_TRASLADO, type Traslados } from '../dominio/traslado';
import { dinero, fecha, instante } from './leer-datos';

export const esquemaTraslados = z.object({
  empresa: z
    .object({
      companiaId: z.string().nullable(),
      razonSocial: z.string().nullable(),
      nit: z.string().nullable(),
      archivada: z.boolean(),
      conCredito: z.boolean(),
    })
    .nullable(),
  desde: z.string().nullable(),
  traslados: z.array(
    z.object({
      id: z.string(),
      cuenta: z.number(),
      companiaId: z.string().nullable(),
      razonSocial: z.string().nullable(),
      monto: z.string(),
      registradoEn: z.string(),
      anulacion: z.object({ anulaId: z.string(), motivo: z.enum(MOTIVOS_DE_TRASLADO) }).nullable(),
    }),
  ),
});

/** La API manda lo que deshace como otro renglón en contra; en la pantalla es un dato del que se deshizo. */
export function aTraslados({
  empresa,
  desde,
  traslados,
}: z.infer<typeof esquemaTraslados>): Traslados {
  const deshechos = new Map(
    traslados.flatMap(({ anulacion, registradoEn }) =>
      anulacion
        ? [[anulacion.anulaId, { motivo: anulacion.motivo, registradoEn: instante(registradoEn) }]]
        : [],
    ),
  );
  return {
    empresa,
    desde: desde === null ? null : fecha(desde),
    traslados: traslados.flatMap(({ anulacion, ...t }) =>
      anulacion
        ? []
        : [
            {
              ...t,
              monto: dinero(t.monto),
              registradoEn: instante(t.registradoEn),
              deshecho: deshechos.get(t.id) ?? null,
            },
          ],
    ),
  };
}

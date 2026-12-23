import { z } from 'zod';
import type { PaginaCompanias } from '../aplicacion/consultar-companias';
import type { Compania } from '../dominio/compania';
import { PLAZO_MAXIMO } from '../dominio/credito';

/** Solo documentan: los límites los aplica el dominio, con su propio mensaje. */
const PLAZO = {
  type: 'integer',
  minimum: 1,
  maximum: PLAZO_MAXIMO,
  description: 'Días para pagar desde la fecha de la factura',
} as const;
const CUPO = {
  description: 'Lo máximo que puede deber al tiempo, en pesos; null, sin tope',
  example: '5000000.00',
};
const CREDITO = 'null: paga al salir';

const escrito = (mensaje: string, maximo: number) =>
  z.string({ error: mensaje }).max(maximo, { error: mensaje });

const datos = {
  razonSocial: escrito('Escribe la razón social', 400),
  correo: escrito('Escribe el correo', 400).nullable(),
  telefono: escrito('Escribe el teléfono', 60).nullable(),
  credito: z
    .strictObject({
      plazoDias: z.number({ error: 'Escribe cuántos días le das' }).meta(PLAZO),
      cupo: escrito('Escribe el tope', 20).meta(CUPO).nullable(),
    })
    .nullable()
    .describe(CREDITO),
};

/** Cuerpo de POST /api/v1/companias. El id lo genera la app: repetir la petición no crea otra. */
export const esquemaRegistrarCompania = z.strictObject({
  companiaId: z.uuid({ error: 'Id inválido' }).toLowerCase(),
  nit: escrito('Escribe el NIT', 40).describe(
    'Con o sin dígito de verificación; si va, debe ser el suyo',
  ),
  ...datos,
});
export type CuerpoRegistrarCompania = z.output<typeof esquemaRegistrarCompania>;

/** Solo lo que cambia. El NIT no se corrige: se archiva y se registra otra. */
export const esquemaEditarCompania = z
  .strictObject(datos)
  .partial()
  .extend({ version: z.int({ error: 'Versión inválida' }).min(1, { error: 'Versión inválida' }) });
export type CuerpoEditarCompania = z.output<typeof esquemaEditarCompania>;

/** Cuerpo de POST /api/v1/companias/busquedas. Vacío trae todas. */
export const esquemaBuscarCompanias = z.strictObject({
  texto: escrito('Escribe el nombre o el NIT', 200),
  archivadas: z.boolean({ error: 'Elige cuáles ver' }),
});
export type CuerpoBuscarCompanias = z.output<typeof esquemaBuscarCompanias>;

export const esquemaCompania = z
  .object({
    companiaId: z.uuid(),
    nit: z.string().meta({ example: '900373913-4' }),
    razonSocial: z.string(),
    correo: z.string().nullable(),
    telefono: z.string().nullable(),
    credito: z
      .object({ plazoDias: z.number().meta(PLAZO), cupo: z.string().meta(CUPO).nullable() })
      .nullable()
      .describe(CREDITO),
    archivada: z.boolean(),
    version: z.int(),
  })
  .meta({ id: 'Compania' });
export type RespuestaCompania = z.output<typeof esquemaCompania>;

export const esquemaCompanias = z
  .object({
    companias: z.array(esquemaCompania),
    hayMas: z.boolean().describe('Hay más de 50: toca afinar la búsqueda'),
    hayArchivadas: z.boolean(),
  })
  .meta({ id: 'CompaniasEncontradas' });
export type RespuestaCompanias = z.output<typeof esquemaCompanias>;

export const aCompania = ({ nit, credito, ...c }: Compania): RespuestaCompania => ({
  companiaId: c.companiaId,
  nit: nit.aTexto(),
  razonSocial: c.razonSocial,
  correo: c.correo,
  telefono: c.telefono,
  credito: credito && { plazoDias: credito.plazoDias, cupo: credito.cupo?.aTexto() ?? null },
  archivada: c.archivada,
  version: c.version,
});

export const aCompanias = ({ companias, ...resto }: PaginaCompanias): RespuestaCompanias => ({
  ...resto,
  companias: companias.map(aCompania),
});

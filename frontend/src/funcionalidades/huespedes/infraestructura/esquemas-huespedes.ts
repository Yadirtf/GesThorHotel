import { TIPOS_DOCUMENTO } from '@gesthor/dominio';
import { z } from 'zod';

import { CANALES } from '../dominio/huespedes';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
const estado = z.enum(['otorgada', 'revocada']);
const documento = z
  .object({ tipo: z.enum(TIPOS_DOCUMENTO), terminaEn: z.string().nullable() })
  .nullable();

export const esquemaHuesped = z.object({
  huespedId: z.string(),
  nombres: z.string(),
  apellidos: z.string().nullable(),
  telefono: z.string().nullable(),
  documento,
  compania: z
    .object({
      companiaId: z.string(),
      nit: z.string(),
      razonSocial: z.string(),
      archivada: z.boolean(),
    })
    .nullable(),
  version: z.number(),
  autorizacion: z.object({
    numero: z.number(),
    estado,
    versionTexto: z.string(),
    cubreCompania: z.boolean(),
    canal: z.enum(CANALES),
    registradaEn: z.string(),
  }),
});

export const esquemaEncontrados = z.object({
  huespedes: z.array(
    z.object({
      huespedId: z.string(),
      nombres: z.string(),
      apellidos: z.string().nullable(),
      telefonoTerminaEn: z.string().nullable(),
      documento,
      estado,
    }),
  ),
  hayMas: z.boolean(),
});

export const esquemaDocumento = z.object({ tipo: z.enum(TIPOS_DOCUMENTO), numero: z.string() });

export const esquemaAutorizacion = z.object({
  abierta: z.boolean(),
  versionTexto: z.string(),
  texto: z.string().nullable(),
  contacto: z
    .object({ responsable: z.number(), correo: z.string(), telefono: z.string() })
    .nullable(),
});

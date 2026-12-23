import { TIPOS_DOCUMENTO } from '@gesthor/dominio';
import { z } from 'zod';
import type { AutorizacionVigente } from '../aplicacion/gestionar-contacto';
import type { VistaHuesped } from '../aplicacion/vista-huesped';
import { CANALES } from '../dominio/autorizacion';

/** El dominio valida el contenido y marca el campo; aquí solo la forma y un tope de tamaño. */
const texto = (maximo: number, error: string) => z.string({ error }).max(maximo, { error });
const TELEFONO = 'Escribe un teléfono válido';
const NUMERO = 'Revisa el número del documento';

const tipo = z.enum(TIPOS_DOCUMENTO, { error: 'Elige el tipo de documento' });
const canal = z.enum(CANALES, { error: 'Elige cómo te está autorizando' });
const nombres = texto(200, 'Escribe los nombres');
const apellidos = texto(200, 'Escribe los apellidos').nullable();
const telefono = texto(40, TELEFONO).nullable();
const documento = z.strictObject({ tipo, numero: texto(40, NUMERO) }).nullable();
/** Lo que se le leyó: si ya no es lo vigente, 409 y hay que leerle lo nuevo. */
const leido = {
  versionTexto: texto(10, 'Falta la versión del texto'),
  responsable: z.int({ error: 'Falta el responsable' }).min(1).max(2_147_483_647),
  canal,
};

/** El id lo genera la app: repetir la petición no crea otra ficha. */
export const esquemaRegistrar = z.strictObject({
  huespedId: z.uuid({ error: 'Id inválido' }).toLowerCase(),
  nombres,
  apellidos,
  telefono,
  documento,
  autorizacion: z.strictObject(leido),
});
export type CuerpoRegistrar = z.output<typeof esquemaRegistrar>;

const version = z.int({ error: 'Falta la versión de la ficha' }).min(1).max(2_147_483_647);
/** Solo lo que cambia; null lo quita. */
export const esquemaEditar = z.strictObject({
  version,
  nombres: nombres.exactOptional(),
  apellidos: apellidos.exactOptional(),
  telefono: telefono.exactOptional(),
  documento: documento.exactOptional(),
});
export type CuerpoEditar = z.output<typeof esquemaEditar>;

export const esquemaBuscar = z.strictObject({
  texto: texto(40, 'Escribe el número del documento o el celular completo'),
});
export type CuerpoBuscar = z.output<typeof esquemaBuscar>;

export const esquemaBuscarNombre = z.strictObject({
  nombre: texto(80, 'Escribe solo el nombre y el apellido'),
});
export type CuerpoBuscarNombre = z.output<typeof esquemaBuscarNombre>;

/** La decisión que se veía en la ficha: si ya no es la última, 409. */
const previa = z.int({ error: 'Falta la decisión anterior' }).min(1).max(2_147_483_647);
export const esquemaDecidir = z.discriminatedUnion('decision', [
  z.strictObject({ decision: z.literal('otorgada'), previa, ...leido }),
  z.strictObject({ decision: z.literal('revocada'), canal }),
]);
export type CuerpoDecidir = z.output<typeof esquemaDecidir>;

export const esquemaContacto = z.strictObject({
  correo: texto(300, 'Escribe un correo válido'),
  telefono: texto(40, TELEFONO),
});
export type CuerpoContacto = z.output<typeof esquemaContacto>;

const documentoVisto = z
  .object({
    tipo: z.enum(TIPOS_DOCUMENTO),
    terminaEn: z.string().nullable().meta({ description: 'null: no se puede leer ahora' }),
  })
  .nullable();
const estado = z.enum(['otorgada', 'revocada']);

export const esquemaHuesped = z
  .object({
    huespedId: z.uuid(),
    nombres: z.string(),
    apellidos: z.string().nullable(),
    telefono: z.string().nullable().meta({ description: 'E.164. null también si está bloqueada' }),
    documento: documentoVisto,
    version: z.int(),
    autorizacion: z.object({
      numero: z.int(),
      estado,
      versionTexto: z.string(),
      canal: z.enum(CANALES),
      registradaEn: z.iso.datetime(),
    }),
  })
  .meta({ id: 'Huesped' });
export type RespuestaHuesped = z.output<typeof esquemaHuesped>;

export const esquemaEncontrados = z
  .object({
    huespedes: z.array(
      z
        .object({
          huespedId: z.uuid(),
          nombres: z.string(),
          apellidos: z.string().nullable(),
          telefonoTerminaEn: z.string().nullable(),
          documento: documentoVisto,
          estado,
        })
        .meta({ id: 'HuespedEncontrado' }),
    ),
    hayMas: z.boolean(),
  })
  .meta({ id: 'HuespedesEncontrados' });
export type RespuestaEncontrados = z.output<typeof esquemaEncontrados>;

export const esquemaDocumento = z
  .object({ tipo: z.enum(TIPOS_DOCUMENTO), numero: z.string() })
  .meta({ id: 'HuespedDocumento' });
export type RespuestaDocumento = z.output<typeof esquemaDocumento>;

export const esquemaAutorizacion = z
  .object({
    abierta: z.boolean().meta({ description: 'Si ya se pueden registrar huéspedes' }),
    versionTexto: z.string(),
    texto: z.string().nullable().meta({ description: 'null: falta el contacto del hotel' }),
    contacto: z
      .object({ responsable: z.int(), correo: z.string(), telefono: z.string() })
      .nullable(),
  })
  .meta({ id: 'HuespedesAutorizacion' });
export type RespuestaAutorizacion = z.output<typeof esquemaAutorizacion>;

export function aHuesped({ autorizacion, ...ficha }: VistaHuesped): RespuestaHuesped {
  const { numero, decision, versionTexto, canal: medio, registradaEn } = autorizacion;
  return {
    huespedId: ficha.huespedId,
    nombres: ficha.nombres,
    apellidos: ficha.apellidos,
    telefono: ficha.telefono,
    documento: ficha.documento,
    version: ficha.version,
    autorizacion: {
      numero,
      estado: decision,
      versionTexto,
      canal: medio,
      registradaEn: registradaEn.toISOString(),
    },
  };
}

/** En los resultados solo va lo que permite reconocerlo. */
export const aEncontrado = (v: VistaHuesped): RespuestaEncontrados['huespedes'][number] => ({
  huespedId: v.huespedId,
  nombres: v.nombres,
  apellidos: v.apellidos,
  telefonoTerminaEn: v.telefono?.slice(-4) ?? null,
  documento: v.documento,
  estado: v.autorizacion.decision,
});

export const aAutorizacion = (v: AutorizacionVigente): RespuestaAutorizacion => ({
  abierta: v.abierta,
  versionTexto: v.version,
  texto: v.texto,
  contacto: v.responsable && {
    responsable: v.responsable.numero,
    correo: v.responsable.correo,
    telefono: v.responsable.telefono,
  },
});

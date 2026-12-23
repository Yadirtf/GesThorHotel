import { z } from 'zod';
import {
  MAXIMO_PRECIOS,
  MAYOR_ESTANCIA_MINIMA,
  MENOR_ESTANCIA_MINIMA,
  type PrecioTipo,
  type Temporada,
} from '../dominio/tarifario';
import { esquemaPlan } from './esquemas-planes';

const MONTO = { description: 'Pesos por noche, con impuestos, en texto', example: '120000.00' };
const DIA = {
  description: 'Día del calendario, AAAA-MM-DD',
  format: 'date',
  example: '2026-12-15',
};

/** El dominio valida el contenido y marca el campo; aquí solo la forma y un tope de tamaño. */
const id = z.uuid({ error: 'Id inválido' }).toLowerCase();
/** Los montos viajan como texto decimal exacto, nunca como número de JSON. */
const precio = z
  .string({ error: 'Escribe el precio' })
  .max(20, { error: 'Escribe el precio' })
  .meta(MONTO);
const fecha = z.string({ error: 'Elige la fecha' }).max(10, { error: 'Elige la fecha' }).meta(DIA);
/** Solo documenta: el límite lo aplica el dominio, con su propio mensaje. */
const INCLUIDAS = { type: 'integer', minimum: 1, maximum: 19 } as const;
/** null: precio fijo. Sin este campo, el precio tiene que ser fijo ya: si cobra por personas, 409. */
const porPersonas = z
  .strictObject({
    una: precio.nullable(),
    adicional: z
      .strictObject({
        incluidas: z.number({ error: 'Elige cuántas personas cubre el precio' }).meta(INCLUIDAS),
        precio,
      })
      .nullable(),
  })
  .nullable()
  .optional()
  .meta({ description: 'Cómo cambia el precio según cuántas personas entran; null, precio fijo' });
/** Solo documenta, como INCLUIDAS. */
const MINIMA = {
  type: 'integer',
  minimum: MENOR_ESTANCIA_MINIMA,
  maximum: MAYOR_ESTANCIA_MINIMA,
  description: 'Noches que reserva, como poco, quien entra en la temporada; null, sin mínimo',
} as const;
const listaDe = <T extends z.ZodType>(monto: T) =>
  z.array(z.strictObject({ tipoId: id, precio: monto, porPersonas })).max(MAXIMO_PRECIOS, {
    error: `Hasta ${MAXIMO_PRECIOS} precios por vez`,
  });

/** Cuerpo de PATCH /api/v1/tarifas: solo los tipos que cambian. */
export const esquemaCambiarBase = z.strictObject({ precios: listaDe(precio) });
export type CuerpoCambiarBase = z.output<typeof esquemaCambiarBase>;

const datosTemporada = {
  nombre: z
    .string({ error: 'Escribe el nombre de la temporada' })
    .max(200, { error: 'Escribe el nombre de la temporada' }),
  desde: fecha,
  hasta: fecha,
  estanciaMinima: z
    .number({ error: 'Elige la estancia mínima' })
    .meta(MINIMA)
    .nullable()
    .optional(),
};

/** Cuerpo de POST /api/v1/temporadas. El id lo genera la app: repetir la petición no crea otra. */
export const esquemaCrearTemporada = z.strictObject({
  temporadaId: id,
  ...datosTemporada,
  precios: listaDe(precio),
});
export type CuerpoCrearTemporada = z.output<typeof esquemaCrearTemporada>;

/** Solo lo que cambia. Un precio null se quita: ese tipo vuelve a cobrar su precio base. */
export const esquemaEditarTemporada = z
  .strictObject({ ...datosTemporada, precios: listaDe(precio.nullable()) })
  .partial();
export type CuerpoEditarTemporada = z.output<typeof esquemaEditarTemporada>;

const esquemaPrecio = z
  .object({
    tipoId: z.uuid(),
    precio: z.string().meta(MONTO),
    porPersonas: z
      .object({
        una: z.string().meta(MONTO).nullable(),
        adicional: z
          .object({ incluidas: z.number().meta(INCLUIDAS), precio: z.string().meta(MONTO) })
          .nullable(),
      })
      .nullable()
      .meta({ description: 'null: precio fijo, sin importar cuántas personas entren' }),
  })
  .meta({ id: 'TarifasPrecio' });

export const esquemaBase = z.object({ base: z.array(esquemaPrecio) }).meta({ id: 'TarifasBase' });
export type RespuestaBase = z.output<typeof esquemaBase>;

export const esquemaTemporada = z
  .object({
    temporadaId: z.uuid(),
    nombre: z.string(),
    desde: z.string().meta(DIA),
    hasta: z.string().meta(DIA),
    estanciaMinima: z.number().meta(MINIMA).nullable(),
    precios: z.array(esquemaPrecio),
  })
  .meta({ id: 'TarifasTemporada' });
export type RespuestaTemporada = z.output<typeof esquemaTemporada>;

export const esquemaTarifas = z
  .object({
    hoy: z.string().meta(DIA),
    base: z.array(esquemaPrecio),
    temporadas: z.array(esquemaTemporada),
    planes: z.array(esquemaPlan),
  })
  .meta({ id: 'Tarifas' });
export type RespuestaTarifas = z.output<typeof esquemaTarifas>;

export const aPrecios = (precios: readonly PrecioTipo[]) =>
  precios.map(({ tipoId, precio, porPersonas: esquema }) => ({
    tipoId,
    precio: precio.aTexto(),
    porPersonas: esquema && {
      una: esquema.una?.aTexto() ?? null,
      adicional: esquema.adicional && {
        incluidas: esquema.adicional.incluidas,
        precio: esquema.adicional.precio.aTexto(),
      },
    },
  }));

export const aTemporada = (t: Temporada): RespuestaTemporada => ({
  temporadaId: t.temporadaId,
  nombre: t.nombre,
  desde: t.desde,
  hasta: t.hasta,
  estanciaMinima: t.estanciaMinima,
  precios: aPrecios(t.precios),
});

import { z } from 'zod';
import type { VistaOcupacion } from '../aplicacion/consultar-ocupacion';
import type { Indicadores } from '../dominio/indicadores';
import { ESTADOS_DIA } from '../dominio/ocupacion';

const fecha = z.string('Elige la fecha').max(10, 'Elige una fecha válida');
export const esquemaPeriodo = z.strictObject({ desde: fecha, hasta: fecha });
export type ConsultaPeriodo = z.output<typeof esquemaPeriodo>;

const monto = z.string().describe('Texto decimal exacto');
const indicadores = {
  habitaciones: z.int().min(0).describe('Habitaciones disponibles, sumadas día a día'),
  vendidas: z.int().min(0).describe('Noches vendidas. Sin las canceladas ni las que no llegaron'),
  sinLlegada: z.int().min(0).describe('De las vendidas que ya pasaron, las que no tienen check-in'),
  ingreso: monto.describe(
    'Lo que valen esas noches, con impuestos y sin consumos. No es lo cobrado',
  ),
  ocupacion: z.string().nullable().describe('Por ciento con un decimal; null sin habitaciones'),
  adr: monto.nullable().describe('Tarifa promedio por noche vendida; null sin ventas'),
  revpar: monto.nullable().describe('Ingreso por habitación disponible; null sin habitaciones'),
};

export const esquemaOcupacion = z
  .object({
    desde: z.iso.date(),
    hasta: z.iso.date().describe('Incluido'),
    primerCierre: z.iso.date().nullable().describe('null: la sede nunca ha cerrado un día'),
    sinCerrar: z
      .int()
      .min(0)
      .describe(
        'Días pasados sin cerrar, estimados con las habitaciones de hoy. No son los que faltan por cerrar',
      ),
    cumplido: z.object(indicadores).describe('Los días que ya pasaron'),
    porVenir: z.object(indicadores).describe('Desde la noche que está corriendo'),
    cobrosPorCancelar: monto.describe(
      'Por cancelar tarde o no llegar, de las que entraban en el periodo, pasadas y por venir. No está en los ingresos',
    ),
    dias: z.array(
      z.object({
        fecha: z.iso.date(),
        estado: z.enum(ESTADOS_DIA).describe('sin-datos: antes de usar el sistema, no suma'),
        ...indicadores,
      }),
    ),
  })
  .meta({ id: 'InformeOcupacion' });
export type RespuestaOcupacion = z.output<typeof esquemaOcupacion>;

const aIndicadores = (i: Indicadores) => ({
  ...{ habitaciones: i.habitaciones, vendidas: i.vendidas, sinLlegada: i.sinLlegada },
  ingreso: i.ingreso.aTexto(),
  ocupacion: i.ocupacion,
  adr: i.adr?.aTexto() ?? null,
  revpar: i.revpar?.aTexto() ?? null,
});

export const aRespuestaOcupacion = (vista: VistaOcupacion): RespuestaOcupacion => ({
  ...{ desde: vista.desde, hasta: vista.hasta },
  ...{ primerCierre: vista.primerCierre, sinCerrar: vista.sinCerrar },
  cumplido: aIndicadores(vista.cumplido),
  porVenir: aIndicadores(vista.porVenir),
  cobrosPorCancelar: vista.cobrosPorCancelar.aTexto(),
  dias: vista.dias.map((dia) => ({ fecha: dia.fecha, estado: dia.estado, ...aIndicadores(dia) })),
});

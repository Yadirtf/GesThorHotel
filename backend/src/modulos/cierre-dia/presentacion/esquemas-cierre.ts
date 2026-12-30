import { z } from 'zod';
import type { Lista } from '../aplicacion/puertos/cierres';
import type { VistaDelCierre } from '../aplicacion/consultar-cierre';

/** Las que caben en una pantalla: es lo más que la consulta devuelve. */
const MAXIMO_MARCAS = 100;

/** Un monto viaja como texto decimal exacto. */
const monto = z.string().regex(/^\d{1,16}\.\d{2}$/, 'Falta lo que se cobra');
const dia = z.iso.date('Elige una fecha válida');

export const esquemaCerrarDia = z
  .strictObject({
    desde: dia.describe('El primer día sin cerrar que se veía'),
    hasta: dia.describe('El último que se cierra: van todos los de en medio'),
    noLlegaron: z
      .array(
        z.strictObject({
          reservaId: z.uuid().toLowerCase(),
          penalidadVista: monto.describe('Lo que se cobraba al decidir. Si cambió, no se cierra'),
          senalesVistas: z
            .boolean()
            .describe('Se le avisó que quizá sí llegó. Si no, y ahora hay señales, no se cierra'),
        }),
      )
      .max(MAXIMO_MARCAS)
      .refine((marcas) => new Set(marcas.map((m) => m.reservaId)).size === marcas.length, {
        error: 'Cada reserva va una sola vez',
      })
      .describe('Las confirmadas una por una. Marcarlas no se deshace'),
  })
  .refine((c) => c.desde <= c.hasta, {
    path: ['hasta'],
    error: 'No puede ser antes del primer día',
  });
export type CuerpoCerrarDia = z.output<typeof esquemaCerrarDia>;

const reserva = {
  reservaId: z.uuid(),
  numero: z.int(),
  huesped: z
    .string()
    .nullable()
    .describe('null: no autorizó sus datos, o retiró el permiso y ya terminó su estadía'),
  habitacion: z.string(),
  entrada: dia,
  salida: dia,
};

export const esquemaCierre = z
  .object({
    ultimoCerrado: dia.nullable().describe('null: esta sede nunca ha cerrado un día'),
    porCerrar: z
      .object({ desde: dia, hasta: dia })
      .nullable()
      .describe('Días que ya terminaron; `desde` es la fecha hotelera. null: está al día'),
    llegadas: z
      .array(
        z.object({
          ...reserva,
          noLlego: z
            .object({
              penalidad: monto.describe('Lo que se cobra si se marca'),
              hastaCuando: dia.describe('El último día para marcarlo'),
            })
            .nullable()
            .describe('null: ya no se puede marcar que no llegó; que sí llegó, todavía'),
          conSenales: z
            .boolean()
            .describe('Tiene consumos, pagos desde que debía entrar o un check-in deshecho'),
        }),
      )
      .describe('Debían llegar y nadie anotó si llegaron; primero las que antes se vencen'),
    hayMasLlegadas: z.boolean(),
    salidas: z.array(z.object(reserva)).describe('Debían irse y siguen sin check-out'),
    hayMasSalidas: z.boolean(),
    cajas: z
      .array(
        z.object({
          persona: z.string().nullable().describe('null: ya no está en el equipo'),
          abiertaEn: z.iso.datetime(),
        }),
      )
      .describe('Seguían abiertas al terminar el último día por cerrar'),
    hayMasCajas: z.boolean(),
  })
  .meta({ id: 'CierreDelDia' });
export type RespuestaCierre = z.output<typeof esquemaCierre>;

const hayMas = ({ primeras, cuantas }: Lista<unknown>): boolean => cuantas > primeras.length;

export const aRespuestaCierre = ({
  ultimoCerrado,
  porCerrar,
  llegadas,
  salidas,
  cajas,
}: VistaDelCierre): RespuestaCierre => ({
  ultimoCerrado,
  porCerrar,
  llegadas: llegadas.primeras.map((l) => ({
    ...laReserva(l),
    noLlego: l.noLlego && { ...l.noLlego, penalidad: l.noLlego.penalidad.aTexto() },
    conSenales: l.conSenales,
  })),
  hayMasLlegadas: hayMas(llegadas),
  salidas: salidas.primeras.map(laReserva),
  hayMasSalidas: hayMas(salidas),
  cajas: cajas.primeras.map(({ persona, abiertaEn }) => ({
    ...{ persona, abiertaEn: abiertaEn.toISOString() },
  })),
  hayMasCajas: hayMas(cajas),
});

/** Solo lo que la pantalla dice: la reserva trae más. */
const laReserva = ({
  reservaId,
  numero,
  huesped,
  habitacion,
  entrada,
  salida,
}: VistaDelCierre['salidas']['primeras'][number]) => ({
  ...{ reservaId, numero, huesped, habitacion, entrada, salida },
});

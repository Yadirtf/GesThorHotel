import { z } from 'zod';
import { esquemaPeriodo } from '../../../compartido/presentacion/validacion/esquema-periodo';
import type {
  DetalleVisto,
  PaginaInformeCaja,
  VistaInformeCaja,
} from '../aplicacion/consultar-informe-caja';
import type { RecaudoPorMedio } from '../dominio/informe-caja';
import { MEDIOS, MOTIVOS_PAGO } from '../dominio/movimiento';
import { MOTIVOS_PAGO_COMPANIA, RETENCIONES } from '../dominio/pago-compania';
import { escribirCursor, esquemaCursor } from './cursor-caja';
import { aRespuestaTurno, esquemaTurno } from './esquemas-caja';

export const esquemaConsultaCajas = esquemaPeriodo.extend({ cursor: esquemaCursor.optional() });
export type ConsultaCajas = z.output<typeof esquemaConsultaCajas>;

const monto = z.string().describe('Texto decimal exacto');
const medio = z.enum(MEDIOS);
const persona = z
  .object({ miembroId: z.uuid(), nombre: z.string() })
  .nullable()
  .describe('null: ya no se puede nombrar, o no se sabe quién fue');

const medios = z
  .array(
    z.object({
      medio,
      cobradoHuespedes: monto,
      cobradoEmpresas: monto,
      devuelto: monto.describe('Lo que se le regresó a huéspedes, en positivo'),
      anulado: monto.describe(
        'Lo que movieron las anulaciones: negativo si se anuló un pago, positivo si se anuló una devolución',
      ),
      neto: monto.describe('Cobrado, menos devuelto y con lo anulado. Sin la base'),
      faltante: monto.describe('Lo que faltó al contar. No se compensa con lo que sobró'),
      sobrante: monto,
    }),
  )
  .describe('Los cuatro medios. No se suman entre sí');

export const esquemaInformeCaja = z
  .object({
    abiertas: z
      .object({
        cuantas: z.int().min(0),
        desde: z.iso.datetime().nullable().describe('La más antigua; null: ninguna'),
      })
      .describe('Las que siguen abiertas, también de antes de esos días: no suman aquí'),
    medios,
    personas: z.array(z.object({ persona, turnos: z.int().min(1), medios })),
    retenciones: z
      .array(
        z.object({
          empresa: z.object({
            companiaId: z.uuid(),
            nit: z.string().nullable().describe('null: quien mira es soporte'),
            razonSocial: z.string(),
          }),
          retencion: z.enum(RETENCIONES),
          persona,
          cuantas: z.int().min(1).describe('También las anuladas'),
          vigente: monto,
          anulado: monto,
        }),
      )
      .describe(
        'Lo que las empresas descontaron, por el día en que se anotó, para cotejarlo con sus certificados',
      ),
    hayMasRetenciones: z.boolean(),
    anuladoDeAntes: z
      .array(z.object({ persona, cuantas: z.int().min(1) }))
      .describe(
        'Anulaciones hechas en estos días de algo de antes. Cambian aquel informe, no este',
      ),
  })
  .meta({ id: 'InformeCaja' });
export type RespuestaInformeCaja = z.output<typeof esquemaInformeCaja>;

export const esquemaCajasDelInforme = z
  .object({
    turnos: z
      .array(
        z.object({
          turno: esquemaTurno,
          devolucionesDeQuienCobro: z
            .int()
            .min(0)
            .describe('Devoluciones de reservas en las que esa persona tenía un pago en pie'),
          anulaciones: z.int().min(0),
        }),
      )
      .describe('Solo las cerradas, de la más nueva a la más antigua, de 30 en 30'),
    siguiente: z.string().nullable().describe('null: no hay más'),
  })
  .meta({ id: 'CajasDelInforme' });
export type RespuestaCajasDelInforme = z.output<typeof esquemaCajasDelInforme>;

const suceso = { id: z.uuid(), medio, monto, registradaEn: z.iso.datetime() };
export const esquemaDetalleCaja = z
  .object({
    turno: esquemaTurno,
    medios,
    devoluciones: z
      .array(
        z.object({
          ...suceso,
          reserva: z.int().describe('El número de la reserva'),
          deQuienCobro: z
            .boolean()
            .describe(
              'Esa misma persona tenía un pago en pie de esa reserva. No cuenta lo que cobró sin caja abierta',
            ),
          anulada: z.boolean(),
        }),
      )
      .describe('De la más nueva a la más antigua, 100 como máximo'),
    anulaciones: z
      .array(
        z.object({
          ...suceso,
          clase: z.enum(['pago', 'devolucion', 'pago-empresa']).describe('Lo que se anuló'),
          reserva: z.int().nullable(),
          empresa: z.string().nullable(),
          motivo: z.enum([...new Set([...MOTIVOS_PAGO, ...MOTIVOS_PAGO_COMPANIA])]),
          persona,
        }),
      )
      .describe(
        'También las hechas después de cerrar. De la más nueva a la más antigua, 100 como máximo',
      ),
    hayMasDevoluciones: z.boolean(),
    hayMasAnulaciones: z.boolean(),
  })
  .meta({ id: 'DetalleDeCaja' });
export type RespuestaDetalleCaja = z.output<typeof esquemaDetalleCaja>;

const aMedio = (m: RecaudoPorMedio) => ({
  medio: m.medio,
  cobradoHuespedes: m.cobradoHuespedes.aTexto(),
  cobradoEmpresas: m.cobradoEmpresas.aTexto(),
  ...{ devuelto: m.devuelto.aTexto(), anulado: m.anulado.aTexto(), neto: m.neto.aTexto() },
  ...{ faltante: m.faltante.aTexto(), sobrante: m.sobrante.aTexto() },
});

export const aRespuestaInformeCaja = (vista: VistaInformeCaja): RespuestaInformeCaja => ({
  abiertas: {
    cuantas: vista.abiertas.cuantas,
    desde: vista.abiertas.desde?.toISOString() ?? null,
  },
  medios: vista.medios.map(aMedio),
  personas: vista.personas.map((p) => ({ ...p, medios: p.medios.map(aMedio) })),
  retenciones: vista.retenciones.map(({ empresa, ...r }) => ({
    empresa: {
      ...{ companiaId: empresa.companiaId, nit: empresa.nit, razonSocial: empresa.razonSocial },
    },
    ...{ retencion: r.retencion, persona: r.persona, cuantas: r.cuantas },
    ...{ vigente: r.vigente.aTexto(), anulado: r.anulado.aTexto() },
  })),
  hayMasRetenciones: vista.hayMasRetenciones,
  anuladoDeAntes: vista.anuladoDeAntes.map((a) => ({ ...a })),
});

export const aRespuestaCajas = ({
  turnos,
  siguiente,
}: PaginaInformeCaja): RespuestaCajasDelInforme => ({
  turnos: turnos.map(({ turno, devolucionesDeQuienCobro, anulaciones }) => ({
    ...{ turno: aRespuestaTurno(turno), devolucionesDeQuienCobro, anulaciones },
  })),
  siguiente: siguiente && escribirCursor(siguiente),
});

const aSuceso = (s: DetalleVisto['devoluciones' | 'anulaciones'][number]) => ({
  ...{ id: s.id, medio: s.medio, monto: s.monto.aTexto() },
  registradaEn: s.registradoEn.toISOString(),
});

export const aRespuestaDetalle = (vista: DetalleVisto): RespuestaDetalleCaja => ({
  turno: aRespuestaTurno(vista.turno),
  medios: vista.medios.map(aMedio),
  devoluciones: vista.devoluciones.map((d) => ({
    ...aSuceso(d),
    ...{ reserva: d.reserva, deQuienCobro: d.deQuienCobro, anulada: d.anulada },
  })),
  anulaciones: vista.anulaciones.map((a) => ({
    ...aSuceso(a),
    ...{ clase: a.clase, ...a.de, motivo: a.motivo, persona: a.persona },
  })),
  hayMasDevoluciones: vista.hayMasDevoluciones,
  hayMasAnulaciones: vista.hayMasAnulaciones,
});

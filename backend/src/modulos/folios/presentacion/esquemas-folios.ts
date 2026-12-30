import { Dinero } from '@gesthor/dominio';
import { z } from 'zod';
import type { VistaFolio } from '../aplicacion/vista-folio';
import { MEDIOS, MOTIVOS_CONSUMO, MOTIVOS_PAGO } from '../dominio/movimiento';
import { MAX_CUENTAS, repartoDe } from '../dominio/reparto';

/** Pesos enteros, más de cero. */
const cobro = z
  .string('Escribe el valor')
  .regex(/^[1-9]\d{0,12}\.00$/, 'Escribe el valor en pesos, mayor que cero')
  .transform((texto, ctx) => {
    const leido = Dinero.deTextoNoNegativo(texto);
    if (leido.ok) return leido.valor;
    ctx.addIssue({ code: 'custom', message: leido.error.mensaje });
    return z.NEVER;
  });
const movimientoId = z
  .uuid('Falta el identificador')
  .toLowerCase()
  .describe('Lo genera la app: repetirlo no lo anota dos veces');

export const esquemaConsumo = z.strictObject({
  movimientoId,
  concepto: z.string('Escribe qué consumió').max(200, 'Escribe qué consumió en menos palabras'),
  monto: cobro.describe('El total, con impuestos'),
});
export type CuerpoConsumo = z.output<typeof esquemaConsumo>;

export const esquemaPago = z.strictObject({
  movimientoId,
  medio: z.enum(MEDIOS, 'Elige cómo paga'),
  monto: cobro,
  cuenta: z
    .int('Elige quién paga')
    .min(1, 'Elige quién paga')
    .max(MAX_CUENTAS, 'Elige quién paga')
    .default(1)
    .describe('La que paga, si la reserva se dividió'),
  saldoVisto: cobro.describe(
    'Lo que le faltaba a esa cuenta en la pantalla. Si ya no es eso, no se guarda',
  ),
});
export type CuerpoPago = z.output<typeof esquemaPago>;

export const esquemaDevolucion = z.strictObject({
  movimientoId,
  medio: z.enum(MEDIOS, 'Elige cómo se le devolvió'),
  monto: cobro,
  cuenta: z
    .int('Elige a qué cuenta')
    .min(1, 'Elige a qué cuenta')
    .max(MAX_CUENTAS, 'Elige a qué cuenta')
    .describe('A la que se le devuelve. La 1 si la reserva no se dividió'),
  aFavorVisto: cobro.describe(
    'Lo que esa cuenta tenía a favor en la pantalla, en positivo. Si ya no es eso, no se guarda',
  ),
});
export type CuerpoDevolucion = z.output<typeof esquemaDevolucion>;

export const esquemaAnularConsumo = z.strictObject({
  motivo: z.enum(MOTIVOS_CONSUMO, 'Elige por qué lo anulas'),
});
export type CuerpoAnularConsumo = z.output<typeof esquemaAnularConsumo>;
export const esquemaAnularPago = z.strictObject({
  motivo: z.enum(MOTIVOS_PAGO, 'Elige por qué lo anulas'),
});
export type CuerpoAnularPago = z.output<typeof esquemaAnularPago>;

/** Tantas partes como cuentas en uso; un cargo anulado puede traer más, porque la suya ya no cuenta. */
const porcentajes = z.array(z.int()).describe('Qué porcentaje paga cada cuenta, desde la 1');
const monto = z.string().regex(/^-?\d{1,16}\.\d{2}$/);

export const esquemaFolio = z
  .object({
    noches: z
      .array(z.object({ fecha: z.iso.date(), precio: monto }))
      .describe('Lo que se cobra de hospedaje. Vacío si se canceló'),
    penalidad: monto
      .nullable()
      .describe('Lo que se cobra por cancelar o no llegar. null: sigue en pie'),
    movimientos: z
      .array(
        z.object({
          id: z.uuid(),
          tipo: z.enum(['consumo', 'pago']),
          monto: monto.describe(
            'Negativo si anula a otro, o si es una devolución: un pago en contra con `anulacion` en null',
          ),
          concepto: z.string().nullable().describe('Solo en un consumo'),
          medio: z.enum(MEDIOS).nullable().describe('Solo en un pago'),
          cuenta: z.int().nullable().describe('La que pagó. Solo en un pago'),
          porcentajes: porcentajes.nullable().describe('Quién lo paga. Solo en un consumo'),
          registradoEn: z.iso.datetime(),
          anulacion: z
            .object({ anulaId: z.uuid(), motivo: z.enum(MOTIVOS_PAGO) })
            .nullable()
            .describe('El renglón que deshace y por qué. null: es un original'),
        }),
      )
      .describe('Del más antiguo al más nuevo'),
    totales: z.object({
      ...{ alojamiento: monto, consumos: monto },
      pagos: monto.describe('Menos lo devuelto'),
      trasladado: monto.describe('Lo que quedó debiendo una empresa. No es dinero recibido'),
    }),
    saldo: monto.describe('Lo que falta por pagar. Negativo: a favor del huésped'),
    cuentas: z
      .array(
        z.object({
          numero: z.int(),
          saldo: monto,
          factura: z
            .object({ estado: z.enum(['pendiente_integracion']) })
            .nullable()
            .describe('null: no hay nada que facturar todavía'),
        }),
      )
      .describe(
        'Lo que le falta a cada cuenta. Una sola si no se ha dividido. Sus saldos suman el saldo',
      ),
    repartoHospedaje: porcentajes,
    versionReparto: z.int().describe('Se manda de vuelta al repartir'),
    cierre: z
      .object({ salidaId: z.uuid(), registradaEn: z.iso.datetime() })
      .nullable()
      .describe('El check-out: desde ahí los cargos no cambian. null: no se ha ido'),
    admiteConsumos: z.boolean().describe('Si hoy se le pueden agregar consumos'),
    version: z.int().describe('Se manda al irse antes: si las fechas cambiaron, no se quita nada'),
    saleDesde: z.iso
      .date()
      .describe('El primer día en que puede hacer el check-out. Con PIN, solo el de su salida'),
    siSeVaHoy: z.iso
      .date()
      .nullable()
      .describe('Hasta qué día se le cobraría si se fuera hoy. null: no se quitaría ninguna noche'),
  })
  .meta({ id: 'Folio' });
export type RespuestaFolio = z.output<typeof esquemaFolio>;

export function aRespuestaFolio(v: VistaFolio): RespuestaFolio {
  const partesDe = (cargo: string | null) => {
    const partes = repartoDe(v.repartos, cargo);
    const ultima = partes.findLastIndex((parte) => parte > 0) + 1;
    return partes.slice(0, Math.max(v.cuentasEnUso, ultima));
  };
  return {
    noches: v.cuenta.cancelacion
      ? []
      : v.cuenta.noches.map(({ fecha, precio }) => ({ fecha, precio: precio.aTexto() })),
    penalidad: v.cuenta.cancelacion?.penalidad.aTexto() ?? null,
    movimientos: v.movimientos.map((m) => ({
      id: m.id,
      tipo: m.tipo,
      monto: m.monto.aTexto(),
      concepto: m.concepto,
      medio: m.medio,
      cuenta: m.tipo === 'pago' ? m.cuenta : null,
      porcentajes: m.tipo === 'consumo' ? partesDe(m.anulacion?.anulaId ?? m.id) : null,
      registradoEn: m.registradoEn.toISOString(),
      anulacion: m.anulacion,
    })),
    totales: {
      alojamiento: v.totales.alojamiento.aTexto(),
      consumos: v.totales.consumos.aTexto(),
      pagos: v.totales.pagos.aTexto(),
      trasladado: v.totales.trasladado.aTexto(),
    },
    saldo: v.totales.saldo.aTexto(),
    cuentas: v.subcuentas
      .slice(0, v.cuentasEnUso)
      .map(({ numero, saldo, factura }) => ({ numero, saldo: saldo.aTexto(), factura })),
    repartoHospedaje: partesDe(null),
    versionReparto: v.repartos.version,
    cierre: v.cuenta.cierre && {
      salidaId: v.cuenta.cierre.salidaId,
      registradaEn: v.cuenta.cierre.registradaEn.toISOString(),
    },
    admiteConsumos: v.admiteConsumos,
    ...{ version: v.cuenta.version, saleDesde: v.saleDesde, siSeVaHoy: v.siSeVaHoy },
  };
}

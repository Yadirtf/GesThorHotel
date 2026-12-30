import { z } from 'zod';

import { MEDIOS } from '@/compartido/dominio/medios-pago';

import type { Porcentajes } from '../dominio/cuentas';
import type { ListaDeSinAnticipo } from '../dominio/garantia';
import { type Folio, MOTIVOS, type Movimiento } from '../dominio/folio';
import { DatoIlegible, dinero, fecha, instante } from './leer-datos';

export const esquemaFolio = z.object({
  noches: z.array(z.object({ fecha: z.string(), precio: z.string() })),
  penalidad: z.string().nullable(),
  movimientos: z.array(
    z.object({
      id: z.string(),
      tipo: z.enum(['consumo', 'pago']),
      monto: z.string(),
      concepto: z.string().nullable(),
      medio: z.enum(MEDIOS).nullable(),
      cuenta: z.number().nullable().default(null),
      porcentajes: z.array(z.number()).nullable().default(null),
      registradoEn: z.string(),
      anulacion: z.object({ anulaId: z.string(), motivo: z.enum(MOTIVOS) }).nullable(),
    }),
  ),
  totales: z.object({
    alojamiento: z.string(),
    consumos: z.string(),
    pagos: z.string(),
    trasladado: z.string().default('0.00'),
  }),
  saldo: z.string(),
  admiteConsumos: z.boolean(),
  // La API anterior no los manda: sin ellos, el check-out es el día de salida y nadie se va antes.
  version: z.number().default(0),
  saleDesde: z.string().default('9999-12-31'),
  siSeVaHoy: z.string().nullable().default(null),
  // Mientras se publica, la API anterior puede responder sin ellos: es una sola cuenta.
  cuentas: z
    .array(
      z.object({
        numero: z.number(),
        saldo: z.string(),
        // Un estado que esta versión no conoce no debe impedir ver la cuenta: no se dice nada de la factura.
        factura: z
          .object({ estado: z.literal('pendiente_integracion') })
          .nullable()
          .catch(null),
      }),
    )
    .default([]),
  repartoHospedaje: z.array(z.number()).default([100]),
  versionReparto: z.number().default(0),
  cierre: z.object({ salidaId: z.string(), registradaEn: z.string() }).nullable().default(null),
});

function porcentajes(partes: readonly number[] | null): Porcentajes {
  const leidos = partes ?? [100];
  const validos = leidos.every((p) => Number.isInteger(p) && p >= 0);
  if (!validos || leidos.reduce((suma, p) => suma + p, 0) !== 100) throw new DatoIlegible();
  return leidos;
}

type Fila = z.infer<typeof esquemaFolio>['movimientos'][number];

/** La API manda la anulación como otro renglón en contra; en la pantalla es un dato del que anula. */
function aMovimientos(filas: readonly Fila[]): readonly Movimiento[] {
  const anulados = new Map(
    filas.flatMap(({ anulacion, registradoEn }) =>
      anulacion
        ? [[anulacion.anulaId, { motivo: anulacion.motivo, registradoEn: instante(registradoEn) }]]
        : [],
    ),
  );
  return filas.flatMap(({ anulacion, ...m }) => {
    if (anulacion) return [];
    const monto = dinero(m.monto);
    // Un pago en contra que no anula a nadie es una devolución (ADR-0029).
    const devuelve = m.tipo === 'pago' && monto.esNegativo();
    return [
      {
        ...m,
        tipo: devuelve ? ('devolucion' as const) : m.tipo,
        monto: devuelve ? monto.negar() : monto,
        cuenta: m.tipo === 'pago' ? (m.cuenta ?? 1) : null,
        porcentajes: m.tipo === 'consumo' ? porcentajes(m.porcentajes) : null,
        registradoEn: instante(m.registradoEn),
        anulado: anulados.get(m.id) ?? null,
      },
    ];
  });
}

export const aFolio = (f: z.infer<typeof esquemaFolio>): Folio => ({
  noches: f.noches.map((n) => ({ fecha: fecha(n.fecha), precio: dinero(n.precio) })),
  penalidad: f.penalidad === null ? null : dinero(f.penalidad),
  movimientos: aMovimientos(f.movimientos),
  alojamiento: dinero(f.totales.alojamiento),
  consumos: dinero(f.totales.consumos),
  pagos: dinero(f.totales.pagos),
  trasladado: dinero(f.totales.trasladado),
  saldo: dinero(f.saldo),
  admiteConsumos: f.admiteConsumos,
  cuentas: (f.cuentas.length > 0 ? f.cuentas : [{ numero: 1, saldo: f.saldo, factura: null }]).map(
    (c) => ({
      numero: c.numero,
      saldo: dinero(c.saldo),
      facturaAfuera: c.factura !== null,
    }),
  ),
  repartoHospedaje: porcentajes(f.repartoHospedaje),
  versionReparto: f.versionReparto,
  version: f.version,
  saleDesde: fecha(f.saleDesde),
  siSeVaHoy: f.siSeVaHoy === null ? null : fecha(f.siSeVaHoy),
  cierre: f.cierre && {
    salidaId: f.cierre.salidaId,
    registradaEn: instante(f.cierre.registradaEn),
  },
});

export const esquemaSinAnticipo = z.object({
  reservas: z.array(
    z.object({
      reservaId: z.string(),
      numero: z.number(),
      entrada: z.string(),
      salida: z.string(),
      huesped: z.string().nullable(),
      grupo: z
        .object({ grupoId: z.string(), numero: z.number(), responsable: z.string().nullable() })
        .nullable(),
      total: z.string(),
    }),
  ),
  hayMas: z.boolean(),
});

export const aSinAnticipo = ({
  reservas,
  hayMas,
}: z.infer<typeof esquemaSinAnticipo>): ListaDeSinAnticipo => ({
  reservas: reservas.map((r) => ({
    ...r,
    entrada: fecha(r.entrada),
    salida: fecha(r.salida),
    total: dinero(r.total),
  })),
  hayMas,
});

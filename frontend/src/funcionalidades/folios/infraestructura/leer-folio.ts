import { Dinero, leerFecha } from '@gesthor/dominio';
import { z } from 'zod';

import type { ListaDeSinAnticipo } from '../dominio/garantia';
import { type Folio, MEDIOS, MOTIVOS, type Movimiento } from '../dominio/folio';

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
      registradoEn: z.string(),
      anulacion: z.object({ anulaId: z.string(), motivo: z.enum(MOTIVOS) }).nullable(),
    }),
  ),
  totales: z.object({ alojamiento: z.string(), consumos: z.string(), pagos: z.string() }),
  saldo: z.string(),
  admiteConsumos: z.boolean(),
});

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otra cuenta. */
export class DatoIlegible extends Error {}
function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}
function fecha(texto: string) {
  const leida = leerFecha(texto);
  if (!leida) throw new DatoIlegible();
  return leida;
}
function instante(texto: string): Date {
  const leido = new Date(texto);
  if (Number.isNaN(leido.getTime())) throw new DatoIlegible();
  return leido;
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
  return filas.flatMap(({ anulacion, ...m }) =>
    anulacion
      ? []
      : [
          {
            ...m,
            monto: dinero(m.monto),
            registradoEn: instante(m.registradoEn),
            anulado: anulados.get(m.id) ?? null,
          },
        ],
  );
}

export const aFolio = (f: z.infer<typeof esquemaFolio>): Folio => ({
  noches: f.noches.map((n) => ({ fecha: fecha(n.fecha), precio: dinero(n.precio) })),
  penalidad: f.penalidad === null ? null : dinero(f.penalidad),
  movimientos: aMovimientos(f.movimientos),
  alojamiento: dinero(f.totales.alojamiento),
  consumos: dinero(f.totales.consumos),
  pagos: dinero(f.totales.pagos),
  saldo: dinero(f.saldo),
  admiteConsumos: f.admiteConsumos,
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

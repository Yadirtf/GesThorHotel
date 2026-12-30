import { Dinero } from '@gesthor/dominio';
import { z } from 'zod';

import { MEDIOS } from '@/compartido/dominio/medios-pago';

import { type MiCaja, MOTIVOS, type RespuestaDeCierre, type TurnoCaja } from '../dominio/caja';

const medio = z.enum(MEDIOS);

export const esquemaMiCaja = z.object({
  abierta: z.object({ id: z.string(), base: z.string(), abiertaEn: z.string() }).nullable(),
  otrasAbiertas: z.array(z.object({ nombre: z.string().nullable(), abiertaEn: z.string() })),
});
export const esquemaTurno = z.object({
  id: z.string(),
  persona: z.object({ miembroId: z.string(), nombre: z.string() }).nullable(),
  propia: z.boolean(),
  base: z.string(),
  abiertaEn: z.string(),
  cierre: z
    .object({
      cerradaEn: z.string(),
      cerradaPor: z.object({ nombre: z.string().nullable() }).nullable(),
      arqueo: z.array(
        z.object({
          medio,
          esperado: z.string(),
          contado: z.string(),
          diferencia: z.string(),
          motivo: z.enum(MOTIVOS).nullable(),
          anuladoDespues: z.string(),
        }),
      ),
    })
    .nullable(),
});
export const esquemaTurnos = z.object({
  turnos: z.array(esquemaTurno),
  siguiente: z.string().nullable(),
});
export const esquemaCierre = z.object({
  turno: esquemaTurno.nullable(),
  diferencias: z.array(z.object({ medio, valor: z.string() })),
});

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otro dinero. */
export class DatoIlegible extends Error {}
export function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}
export function instante(texto: string): Date {
  const leido = new Date(texto);
  if (Number.isNaN(leido.getTime())) throw new DatoIlegible();
  return leido;
}

export const aMiCaja = ({ abierta, otrasAbiertas }: z.infer<typeof esquemaMiCaja>): MiCaja => ({
  abierta: abierta && {
    id: abierta.id,
    base: dinero(abierta.base),
    abiertaEn: instante(abierta.abiertaEn),
  },
  otrasAbiertas: otrasAbiertas.map((otra) => ({ ...otra, abiertaEn: instante(otra.abiertaEn) })),
});

export const aTurno = ({ cierre, ...turno }: z.infer<typeof esquemaTurno>): TurnoCaja => ({
  ...turno,
  base: dinero(turno.base),
  abiertaEn: instante(turno.abiertaEn),
  cierre: cierre && {
    cerradaEn: instante(cierre.cerradaEn),
    cerradaPor: cierre.cerradaPor,
    arqueo: cierre.arqueo.map((renglon) => ({
      ...renglon,
      esperado: dinero(renglon.esperado),
      contado: dinero(renglon.contado),
      diferencia: dinero(renglon.diferencia),
      anuladoDespues: dinero(renglon.anuladoDespues),
    })),
  },
});

export function aCierre({ turno, diferencias }: z.infer<typeof esquemaCierre>): RespuestaDeCierre {
  if (turno) return { cerrada: true, turno: aTurno(turno) };
  // Ni cerró ni dice qué no cuadra: no hay nada que mostrar.
  if (diferencias.length === 0) throw new DatoIlegible();
  return {
    cerrada: false,
    diferencias: diferencias.map((d) => ({ medio: d.medio, valor: dinero(d.valor) })),
  };
}

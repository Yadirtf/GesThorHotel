import { Dinero, type Fecha, leerFecha } from '@gesthor/dominio';
import { z } from 'zod';

import type { Cierre, Dias } from '../dominio/cierre';

const reserva = {
  reservaId: z.string(),
  numero: z.number(),
  huesped: z.string().nullable(),
  habitacion: z.string(),
  entrada: z.string(),
  salida: z.string(),
};
export const esquemaCierre = z.object({
  ultimoCerrado: z.string().nullable(),
  porCerrar: z.object({ desde: z.string(), hasta: z.string() }).nullable(),
  llegadas: z.array(
    z.object({
      ...reserva,
      noLlego: z.object({ penalidad: z.string(), hastaCuando: z.string() }).nullable(),
      conSenales: z.boolean(),
    }),
  ),
  hayMasLlegadas: z.boolean(),
  salidas: z.array(z.object(reserva)),
  hayMasSalidas: z.boolean(),
  cajas: z.array(z.object({ persona: z.string().nullable(), abiertaEn: z.string() })),
  hayMasCajas: z.boolean(),
});

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otro cobro u otro día. */
export class DatoIlegible extends Error {}
function fecha(texto: string): Fecha {
  const leida = leerFecha(texto);
  if (!leida) throw new DatoIlegible();
  return leida;
}
function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}
function instante(texto: string): Date {
  const leido = new Date(texto);
  if (Number.isNaN(leido.getTime())) throw new DatoIlegible();
  return leido;
}
function dias({ desde, hasta }: { readonly desde: string; readonly hasta: string }): Dias {
  const leidos = { desde: fecha(desde), hasta: fecha(hasta) };
  if (leidos.hasta < leidos.desde) throw new DatoIlegible();
  return leidos;
}

export const aCierre = (crudo: z.infer<typeof esquemaCierre>): Cierre => ({
  ...crudo,
  ultimoCerrado: crudo.ultimoCerrado === null ? null : fecha(crudo.ultimoCerrado),
  porCerrar: crudo.porCerrar && dias(crudo.porCerrar),
  llegadas: crudo.llegadas.map((l) => ({
    ...l,
    entrada: fecha(l.entrada),
    salida: fecha(l.salida),
    noLlego: l.noLlego && {
      penalidad: dinero(l.noLlego.penalidad),
      hastaCuando: fecha(l.noLlego.hastaCuando),
    },
  })),
  salidas: crudo.salidas.map((s) => ({ ...s, salida: fecha(s.salida) })),
  cajas: crudo.cajas.map((c) => ({ ...c, abiertaEn: instante(c.abiertaEn) })),
});

import { Dinero, exito, fallo, type Fecha, leerFecha, type Resultado } from '@gesthor/dominio';
import { z } from 'zod';

import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { Reserva } from '../dominio/reserva';

export const esquemaMotivo = z.enum(['huesped', 'hotel', 'no-show']);

/** Una reserva como la manda la API, en la lista y al crearla, buscarla o cancelarla. */
export const esquemaReserva = z.object({
  reservaId: z.string(),
  numero: z.number(),
  entrada: z.string(),
  salida: z.string(),
  personas: z.number(),
  tipo: z.string(),
  huesped: z.string().nullable(),
  plan: z.object({ nombre: z.string(), noReembolsable: z.boolean() }).nullable(),
  total: z.string(),
  cancelacion: z.object({ motivo: esquemaMotivo, penalidad: z.string() }).nullable(),
  cancelable: z.array(esquemaMotivo),
});

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otro precio u otra fecha. */
class DatoIlegible extends Error {}

export function fecha(texto: string): Fecha {
  const leida = leerFecha(texto);
  if (!leida) throw new DatoIlegible();
  return leida;
}
export function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}
export const estadia = (e: { entrada: string; salida: string }) => ({
  entrada: fecha(e.entrada),
  salida: fecha(e.salida),
});

export const aReserva = (r: z.infer<typeof esquemaReserva>): Reserva => ({
  ...r,
  ...estadia(r),
  total: dinero(r.total),
  cancelacion: r.cancelacion && {
    motivo: r.cancelacion.motivo,
    penalidad: dinero(r.cancelacion.penalidad),
  },
});

/** De la respuesta HTTP al dominio, con los errores en los términos de cada tarea. */
export const convertirCon =
  <E>(traducir: (error: ErrorHttp) => E) =>
  async <A, B>(
    respuesta: Promise<Resultado<A, ErrorHttp>>,
    aDominio: (dato: A) => B,
  ): Promise<Resultado<B, E>> => {
    const r = await respuesta;
    if (!r.ok) return fallo(traducir(r.error));
    try {
      return exito(aDominio(r.valor));
    } catch (error) {
      if (error instanceof DatoIlegible) return fallo(traducir({ tipo: 'formato' }));
      throw error;
    }
  };

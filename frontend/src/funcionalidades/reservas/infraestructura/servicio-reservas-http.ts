import { Dinero, type Fecha, fallo, leerFecha, type Resultado, exito } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioReservas } from '../aplicacion/puertos/servicio-reservas';
import type { Cotizacion, ErrorReservas, Reserva } from '../dominio/reserva';
import { traducirErrorReservas } from './traducir-error-reservas';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
const esquemaCotizacion = z.object({
  hoy: z.string(),
  entrada: z.string(),
  salida: z.string(),
  tipos: z.array(
    z.object({
      tipoId: z.string(),
      nombre: z.string(),
      capacidad: z.number(),
      libres: z.number(),
      problema: z.enum(['no-caben', 'sin-precio']).nullable(),
      total: z.string().nullable(),
      tramos: z.array(z.object({ desde: z.string(), noches: z.number(), precio: z.string() })),
    }),
  ),
  otrasFechas: z.array(z.object({ entrada: z.string(), salida: z.string() })),
});
const esquemaReserva = z.object({
  reservaId: z.string(),
  numero: z.number(),
  entrada: z.string(),
  salida: z.string(),
  personas: z.number(),
  tipo: z.string(),
  huesped: z.string().nullable(),
  total: z.string(),
});
const esquemaReservas = z.object({
  reservas: z.array(esquemaReserva),
  siguiente: z.string().nullable(),
});

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otro precio u otra fecha. */
class DatoIlegible extends Error {}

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
const estadia = (e: { entrada: string; salida: string }) => ({
  entrada: fecha(e.entrada),
  salida: fecha(e.salida),
});

const aCotizacion = (c: z.infer<typeof esquemaCotizacion>): Cotizacion => ({
  ...estadia(c),
  hoy: fecha(c.hoy),
  tipos: c.tipos.map((tipo) => ({
    ...tipo,
    total: tipo.total === null ? null : dinero(tipo.total),
    tramos: tipo.tramos.map(({ desde, noches, precio }) => ({
      desde: fecha(desde),
      noches,
      precio: dinero(precio),
    })),
  })),
  otrasFechas: c.otrasFechas.map(estadia),
});
const aReserva = (r: z.infer<typeof esquemaReserva>): Reserva => ({
  ...r,
  ...estadia(r),
  total: dinero(r.total),
});

async function convertir<A, B>(
  respuesta: Promise<Resultado<A, ErrorHttp>>,
  aDominio: (dato: A) => B,
): Promise<Resultado<B, ErrorReservas>> {
  const r = await respuesta;
  if (!r.ok) return fallo(traducirErrorReservas(r.error));
  try {
    return exito(aDominio(r.valor));
  } catch (error) {
    if (error instanceof DatoIlegible) return fallo({ tipo: 'inesperado' });
    throw error;
  }
}

const RUTA = '/api/v1/reservas';

export const crearServicioReservasHttp = (cliente: ClienteHttp): ServicioReservas => ({
  cotizar: ({ entrada, salida }, personas) =>
    convertir(
      cliente.obtener('/api/v1/disponibilidad', esquemaCotizacion, {
        consulta: { entrada, salida, personas },
      }),
      aCotizacion,
    ),
  crear: (pedido) =>
    convertir(
      cliente.enviar(RUTA, { ...pedido, totalVisto: pedido.totalVisto.aTexto() }, esquemaReserva),
      aReserva,
    ),
  ultimas: (cursor) =>
    convertir(
      cliente.obtener(RUTA, esquemaReservas, { consulta: cursor ? { cursor } : {} }),
      ({ reservas, siguiente }) => ({ reservas: reservas.map(aReserva), siguiente }),
    ),
});

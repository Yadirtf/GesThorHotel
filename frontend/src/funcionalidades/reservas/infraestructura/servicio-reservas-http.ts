import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioReservas } from '../aplicacion/puertos/servicio-reservas';
import type { Cotizacion } from '../dominio/reserva';
import {
  aReserva,
  conMontos,
  convertirCon,
  dinero,
  esquemaCancelacion,
  esquemaReserva,
  estadia,
  fecha,
} from './leer-reserva';
import { crearApartadasHttp } from './apartadas-http';
import { crearCambiosHttp } from './cambios-http';
import { crearCambioHabitacionHttp } from './cambio-habitacion-http';
import { crearCancelacionesHttp } from './cancelaciones-http';
import { crearGruposHttp } from './grupos-http';
import { crearHojasHttp } from './hojas-http';
import { crearLlegadasHttp } from './llegadas-http';
import { crearSinReservaHttp } from './sin-reserva-http';
import { traducirErrorBuscar, traducirErrorReservas } from './traducir-error-reservas';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
const esquemaCotizacion = z.object({
  hoy: z.string(),
  entrada: z.string(),
  salida: z.string(),
  estanciaMinima: z.number().nullable(),
  tipos: z.array(
    z.object({
      tipoId: z.string(),
      nombre: z.string(),
      capacidad: z.number(),
      libres: z.number(),
      problema: z.enum(['no-caben', 'sin-precio']).nullable(),
      total: z.string().nullable(),
      tramos: z.array(z.object({ desde: z.string(), noches: z.number(), precio: z.string() })),
      planes: z.array(z.object({ planId: z.string(), total: z.string() })),
    }),
  ),
  planes: z.array(
    z.object({
      planId: z.string(),
      nombre: z.string(),
      suplemento: z.string().nullable(),
      descuento: z.number().nullable(),
      noReembolsable: z.boolean(),
      convenio: z.boolean(),
    }),
  ),
  otrasFechas: z.array(z.object({ entrada: z.string(), salida: z.string() })),
});
const esquemaReservas = z.object({
  reservas: z.array(esquemaReserva),
  siguiente: z.string().nullable(),
});

const esquemaHistorial = z.object({
  reservas: z.array(
    esquemaReserva
      .pick({ reservaId: true, numero: true, entrada: true, salida: true, tipo: true, total: true })
      .extend({ sedeId: z.string(), sede: z.string(), cancelacion: esquemaCancelacion }),
  ),
  hayMas: z.boolean(),
});

const aCotizacion = (c: z.infer<typeof esquemaCotizacion>): Cotizacion => ({
  ...estadia(c),
  hoy: fecha(c.hoy),
  estanciaMinima: c.estanciaMinima,
  tipos: c.tipos.map((tipo) => ({
    ...tipo,
    total: tipo.total === null ? null : dinero(tipo.total),
    tramos: tipo.tramos.map(({ desde, noches, precio }) => ({
      desde: fecha(desde),
      noches,
      precio: dinero(precio),
    })),
    planes: tipo.planes.map(({ planId, total }) => ({ planId, total: dinero(total) })),
  })),
  planes: c.planes.map(({ planId, nombre, noReembolsable, convenio }) => ({
    planId,
    nombre,
    noReembolsable,
    convenio,
  })),
  otrasFechas: c.otrasFechas.map(estadia),
});
const convertir = convertirCon(traducirErrorReservas);
const convertirBusqueda = convertirCon(traducirErrorBuscar);
const RUTA = '/api/v1/reservas';

export const crearServicioReservasHttp = (cliente: ClienteHttp): ServicioReservas => ({
  cotizar: ({ entrada, salida }, personas, companiaId) =>
    convertir(
      cliente.obtener('/api/v1/disponibilidad', esquemaCotizacion, {
        consulta: { entrada, salida, personas, ...(companiaId ? { companiaId } : {}) },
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
  porNumero: (numero) =>
    convertirBusqueda(
      cliente.obtener('/api/v1/reservas/numero/{numero}', esquemaReserva, {
        parametros: { numero: String(numero) },
      }),
      aReserva,
    ),
  porId: (reservaId) =>
    convertirBusqueda(
      cliente.obtener('/api/v1/reservas/{reservaId}', esquemaReserva, {
        parametros: { reservaId },
      }),
      aReserva,
    ),
  deHuesped: (huespedId) =>
    convertir(
      cliente.obtener('/api/v1/reservas/de-huesped/{huespedId}', esquemaHistorial, {
        parametros: { huespedId },
      }),
      ({ reservas, hayMas }) => ({
        reservas: reservas.map((r) => ({ ...r, ...conMontos(r) })),
        hayMas,
      }),
    ),
  ...crearCancelacionesHttp(cliente),
  ...crearCambiosHttp(cliente),
  ...crearCambioHabitacionHttp(cliente),
  ...crearGruposHttp(cliente),
  ...crearApartadasHttp(cliente),
  ...crearLlegadasHttp(cliente),
  ...crearSinReservaHttp(cliente),
  ...crearHojasHttp(cliente),
});

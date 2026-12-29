import { exito, fallo, type Fecha, leerFecha } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioCalendario } from '../aplicacion/puertos/servicio-calendario';
import { type Calendario, type ErrorCalendario, ESTADOS_HOY } from '../dominio/calendario';

const esquemaGrupo = z.object({
  grupoId: z.string(),
  numero: z.number(),
  responsable: z.string().nullable(),
});

/** El cliente HTTP exige que coincida exactamente con el contrato generado. */
const esquemaCalendario = z.object({
  hoy: z.string(),
  desde: z.string(),
  hasta: z.string(),
  pisos: z.array(z.object({ pisoId: z.string(), nombre: z.string() })),
  tipos: z.array(z.object({ tipoId: z.string(), nombre: z.string(), capacidad: z.number() })),
  habitaciones: z.array(
    z.object({
      habitacionId: z.string(),
      numero: z.string(),
      pisoId: z.string().nullable(),
      tipoId: z.string(),
      estado: z.enum(ESTADOS_HOY).nullable(),
      estadias: z.array(
        z.object({
          reservaId: z.string(),
          numero: z.number(),
          huesped: z.string().nullable(),
          grupo: esquemaGrupo.nullable(),
          entrada: z.string(),
          salida: z.string(),
          version: z.number(),
          personas: z.number(),
          tipoVendidoId: z.string().nullable(),
          alojado: z.boolean(),
          // La API anterior no lo manda.
          yaSalio: z.boolean().default(false),
          habitacionDesde: z.string().nullable().default(null),
        }),
      ),
      dejadas: z
        .array(z.object({ reservaId: z.string(), desde: z.string(), hasta: z.string() }))
        .default([]),
      apartadas: z.array(
        z.object({
          bloqueoId: z.string(),
          grupo: esquemaGrupo,
          entrada: z.string(),
          salida: z.string(),
          hasta: z.string(),
        }),
      ),
    }),
  ),
});

class FechaIlegible extends Error {}
function fecha(texto: string): Fecha {
  const leida = leerFecha(texto);
  if (!leida) throw new FechaIlegible();
  return leida;
}

const aCalendario = (c: z.infer<typeof esquemaCalendario>): Calendario => ({
  ...c,
  hoy: fecha(c.hoy),
  desde: fecha(c.desde),
  hasta: fecha(c.hasta),
  habitaciones: c.habitaciones.map((h) => ({
    ...h,
    estadias: h.estadias.map((e) => ({
      ...e,
      entrada: fecha(e.entrada),
      salida: fecha(e.salida),
      habitacionDesde: e.habitacionDesde === null ? null : fecha(e.habitacionDesde),
    })),
    dejadas: h.dejadas.map((d) => ({ ...d, desde: fecha(d.desde), hasta: fecha(d.hasta) })),
    apartadas: h.apartadas.map((a) => ({
      ...a,
      entrada: fecha(a.entrada),
      salida: fecha(a.salida),
      hasta: fecha(a.hasta),
    })),
  })),
});

function traducir(error: ErrorHttp): ErrorCalendario {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  if (error.estado === 400) return 'fechas';
  if (error.estado !== 403) return 'inesperado';
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  return cuerpo.success && cuerpo.data.codigo === 'cuenta.requiere_contrasena'
    ? 'pide-contrasena'
    : 'sin-permiso';
}

export const crearServicioCalendarioHttp = (cliente: ClienteHttp): ServicioCalendario => ({
  ver: async (desde, noches) => {
    const r = await cliente.obtener('/api/v1/calendario', esquemaCalendario, {
      consulta: { ...(desde ? { desde } : {}), noches },
    });
    if (!r.ok) return fallo(traducir(r.error));
    try {
      return exito(aCalendario(r.valor));
    } catch (causa) {
      if (causa instanceof FechaIlegible) return fallo('inesperado');
      throw causa;
    }
  },
});

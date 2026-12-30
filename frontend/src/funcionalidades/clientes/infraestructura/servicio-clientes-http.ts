import { exito, fallo } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioClientes } from '../aplicacion/puertos/servicio-clientes';
import type { ErrorClientes, FichaCliente, PaginaDeClientes } from '../dominio/cliente';
import { diaDe, type Hotel, ultimoDiaAntesDe } from '../dominio/cortesia';

/** Las formas del contrato. El cliente HTTP exige que coincidan exactamente. */
const esquemaHotel = z.object({
  hotelId: z.string(),
  nit: z.string(),
  razonSocial: z.string(),
  sedes: z.array(
    z.object({
      sedeId: z.string(),
      nombre: z.string(),
      modulos: z.array(
        z.object({
          modulo: z.string(),
          estado: z.enum(['activo', 'solo-lectura']),
          origen: z.enum(['suscripcion', 'prueba', 'regalo']),
          venceEn: z.string().nullable(),
        }),
      ),
    }),
  ),
});
const esquemaPlan = z
  .object({ nombre: z.string(), estado: z.enum(['vigente', 'vencido']), ultimoDia: z.string() })
  .nullable();
const esquemaFicha = esquemaHotel.extend({
  registradoEn: z.string(),
  plan: esquemaPlan,
  historial: z.array(
    z.object({
      sedeId: z.string(),
      modulo: z.string(),
      tipo: z.enum(['otorgar', 'revocar']),
      origen: z.enum(['suscripcion', 'prueba', 'regalo']),
      venceEn: z.string().nullable(),
      motivo: z.string().nullable(),
      registradoEn: z.string(),
    }),
  ),
});
const esquemaClientes = z.object({
  clientes: z.array(
    z.object({
      hotelId: z.string(),
      razonSocial: z.string(),
      registradoEn: z.string(),
      sedes: z.object({ cuantas: z.number(), nombres: z.array(z.string()) }),
      plan: esquemaPlan,
      modulos: z.array(z.object({ modulo: z.string(), sedes: z.number() })),
    }),
  ),
  siguiente: z.string().nullable(),
});

const hastaDe = (venceEn: string | null) => (venceEn === null ? null : ultimoDiaAntesDe(venceEn));

const aHotel = ({ sedes, ...hotel }: z.output<typeof esquemaHotel>): Hotel => ({
  ...hotel,
  sedes: sedes.map(({ modulos, ...sede }) => ({
    ...sede,
    modulos: modulos.map((m) => ({
      ...m,
      ultimoDia: hastaDe(m.venceEn),
    })),
  })),
});

function aFicha(ficha: z.output<typeof esquemaFicha>): FichaCliente {
  const { registradoEn, plan, historial, ...hotel } = ficha;
  return {
    ...aHotel(hotel),
    desde: diaDe(registradoEn),
    plan,
    historial: historial.map(({ venceEn, registradoEn: cuando, ...cambio }) => ({
      ...cambio,
      ultimoDia: hastaDe(venceEn),
      cuando: new Date(cuando),
    })),
  };
}

const aPagina = ({ clientes, siguiente }: z.output<typeof esquemaClientes>): PaginaDeClientes => ({
  clientes: clientes.map(({ registradoEn, ...cliente }) => ({
    ...cliente,
    desde: diaDe(registradoEn),
  })),
  siguiente,
});

/** Lo que la API explica en palabras de la persona. */
const EXPLICADOS = [400, 404, 409, 429];

function traducir(error: ErrorHttp): ErrorClientes {
  if (error.tipo === 'red') return { tipo: 'sin-conexion' };
  if (error.tipo === 'tiempo-agotado') return { tipo: 'sin-respuesta' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 401) return { tipo: 'sin-sesion' };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  if (!cuerpo.success || !EXPLICADOS.includes(error.estado)) return { tipo: 'inesperado' };
  const { codigo, mensaje } = cuerpo.data;
  if (codigo === 'consola.hotel_no_encontrado') return { tipo: 'no-encontrado' };
  if (codigo === 'consola.hotel_inexistente') return { tipo: 'inexistente' };
  return { tipo: 'rechazada', mensaje, corregible: [400, 429].includes(error.estado) };
}

/** Leer no deja nada a medias: si tardó, se puede repetir sin cuidado. */
const alLeer = (error: ErrorHttp): ErrorClientes =>
  error.tipo === 'tiempo-agotado' ? { tipo: 'sin-conexion' } : traducir(error);

export const crearServicioClientesHttp = (cliente: ClienteHttp): ServicioClientes => ({
  async listar(cursor) {
    const r = await cliente.obtener('/api/v1/consola/hoteles', esquemaClientes, {
      consulta: cursor ? { cursor } : {},
    });
    return r.ok ? exito(aPagina(r.valor)) : fallo(alLeer(r.error));
  },
  async buscar(nit) {
    const r = await cliente.enviar('/api/v1/consola/hoteles/consultas', { nit }, esquemaHotel);
    return r.ok ? exito(aHotel(r.valor)) : fallo(alLeer(r.error));
  },
  async ver(hotelId) {
    const r = await cliente.obtener('/api/v1/consola/hoteles/{hotelId}', esquemaFicha, {
      parametros: { hotelId },
    });
    // Una dirección mal copiada: para quien la abre, ese cliente no existe.
    if (!r.ok && r.error.tipo === 'respuesta' && r.error.estado === 400) {
      return fallo({ tipo: 'inexistente' });
    }
    return r.ok ? exito(aFicha(r.valor)) : fallo(alLeer(r.error));
  },
  async dar({ modulos, ...cortesia }) {
    const cuerpo = { ...cortesia, modulos: [...modulos] };
    const r = await cliente.enviar('/api/v1/consola/cortesias', cuerpo, esquemaHotel);
    return r.ok ? exito(aHotel(r.valor)) : fallo(traducir(r.error));
  },
  async retirar({ modulos, ...retiro }) {
    const cuerpo = { ...retiro, modulos: [...modulos] };
    const r = await cliente.enviar('/api/v1/consola/cortesias/retiros', cuerpo, esquemaHotel);
    return r.ok ? exito(aHotel(r.valor)) : fallo(traducir(r.error));
  },
});

import { exito, fallo } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioCortesias } from '../aplicacion/puertos/servicio-cortesias';
import { type ErrorCortesias, type Hotel, ultimoDiaAntesDe } from '../dominio/cortesia';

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
const esquemaAvisos = z.object({
  avisos: z.array(
    z.object({
      sedeId: z.string(),
      modulo: z.string(),
      origen: z.enum(['prueba', 'regalo']),
      tipo: z.enum(['por-vencer', 'vencido']),
      venceEn: z.string(),
    }),
  ),
});

const aHotel = ({ sedes, ...hotel }: z.output<typeof esquemaHotel>): Hotel => ({
  ...hotel,
  sedes: sedes.map(({ modulos, ...sede }) => ({
    ...sede,
    modulos: modulos.map(({ venceEn, ...m }) => ({
      ...m,
      ultimoDia: venceEn === null ? null : ultimoDiaAntesDe(venceEn),
    })),
  })),
});

/** Lo que la API explica en palabras de la persona. */
const EXPLICADOS = [400, 404, 409, 429];

function traducir(error: ErrorHttp): ErrorCortesias {
  if (error.tipo === 'red') return { tipo: 'sin-conexion' };
  if (error.tipo === 'tiempo-agotado') return { tipo: 'sin-respuesta' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 401) return { tipo: 'sin-sesion' };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  if (!cuerpo.success || !EXPLICADOS.includes(error.estado)) return { tipo: 'inesperado' };
  const { codigo, mensaje } = cuerpo.data;
  return codigo === 'consola.hotel_no_encontrado'
    ? { tipo: 'no-encontrado' }
    : { tipo: 'rechazada', mensaje };
}

export const crearServicioCortesiasHttp = (cliente: ClienteHttp): ServicioCortesias => ({
  async buscar(nit) {
    const r = await cliente.enviar('/api/v1/consola/hoteles/consultas', { nit }, esquemaHotel);
    if (r.ok) return exito(aHotel(r.valor));
    // Buscar no deja nada a medias: se puede repetir sin cuidado.
    return fallo(r.error.tipo === 'tiempo-agotado' ? { tipo: 'sin-conexion' } : traducir(r.error));
  },
  async dar({ modulos, ...cortesia }) {
    const r = await cliente.enviar(
      '/api/v1/consola/cortesias',
      { ...cortesia, modulos: [...modulos] },
      esquemaHotel,
    );
    return r.ok ? exito(aHotel(r.valor)) : fallo(traducir(r.error));
  },
  async avisos() {
    const r = await cliente.obtener('/api/v1/avisos-de-modulos', esquemaAvisos);
    if (!r.ok) return fallo(traducir(r.error));
    return exito(
      r.valor.avisos.map(({ venceEn, ...a }) => ({ ...a, ultimoDia: ultimoDiaAntesDe(venceEn) })),
    );
  },
});

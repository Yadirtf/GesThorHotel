import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioGrupos } from '../aplicacion/puertos/servicio-grupos';
import type { ErrorGrupo, GrupoCompleto, PedidoAlGrupo } from '../dominio/grupo';
import {
  aReserva,
  codigoDe,
  convertirCon,
  dinero,
  esquemaGrupoDeReserva,
  esquemaReserva,
  estadia,
  fecha,
} from './leer-reserva';
import { traducirErrorBuscar, traducirErrorReservas } from './traducir-error-reservas';

export const esquemaGrupo = esquemaGrupoDeReserva.extend({
  empresa: z
    .object({ companiaId: z.string(), nit: z.string().nullable(), archivada: z.boolean() })
    .nullable(),
  reservas: z.array(esquemaReserva),
  total: z.string(),
  apartadas: z.array(
    z.object({
      bloqueoId: z.string(),
      entrada: z.string(),
      salida: z.string(),
      hasta: z.string(),
      habitaciones: z.array(
        z.object({ tipoId: z.string(), tipo: z.string(), cuantas: z.number() }),
      ),
    }),
  ),
});
const esquemaGrupos = z.object({
  grupos: z.array(
    esquemaGrupoDeReserva.extend({
      entrada: z.string(),
      salida: z.string(),
      habitaciones: z.number(),
      apartadas: z.number(),
    }),
  ),
  hayMas: z.boolean(),
});

const PROPIOS = {
  'grupo.sin_cupo': 'agotada',
  'grupo.id_en_uso': 'id-en-uso',
  'grupo.compania_archivada': 'compania-archivada',
  'grupo.tope_alcanzado': 'tope',
  'grupo.no_encontrado': 'grupo-no-encontrado',
  'bloqueo.no_encontrado': 'apartadas-no-encontradas',
  'bloqueo.ya_liberado': 'ya-liberadas',
} as const;
const esPropio = (codigo: string | undefined): codigo is keyof typeof PROPIOS =>
  codigo !== undefined && Object.hasOwn(PROPIOS, codigo);

export function traducirErrorGrupo(error: ErrorHttp): ErrorGrupo {
  const codigo = codigoDe(error);
  if (esPropio(codigo)) return { tipo: 'rechazada', rechazo: PROPIOS[codigo] };
  if (error.tipo === 'respuesta' && error.estado === 429) return { tipo: 'muy-seguido' };
  const comun = traducirErrorReservas(error);
  if (comun.tipo !== 'rechazada') return comun;
  const { rechazo } = comun;
  return rechazo === 'incierta' || rechazo === 'habitacion-ocupada'
    ? { tipo: 'inesperado' }
    : { tipo: 'rechazada', rechazo };
}
const convertir = convertirCon(traducirErrorGrupo);

export const aGrupo = (g: z.infer<typeof esquemaGrupo>): GrupoCompleto => ({
  ...g,
  reservas: g.reservas.map(aReserva),
  total: dinero(g.total),
  apartadas: g.apartadas.map((a) => ({ ...a, ...estadia(a), hasta: fecha(a.hasta) })),
});
const cuerpoDe = ({ entrada, salida, planId, totalVisto, habitaciones }: PedidoAlGrupo) => ({
  ...{ entrada, salida, planId },
  totalVisto: totalVisto.aTexto(),
  habitaciones: habitaciones.map((h) => ({ ...h })),
});

export const crearGruposHttp = (cliente: ClienteHttp): ServicioGrupos => ({
  crearGrupo: ({ grupoId, responsableId, companiaId, ...venta }) =>
    convertir(
      cliente.enviar(
        '/api/v1/grupos',
        {
          ...{ grupoId, responsableId, ...cuerpoDe(venta) },
          ...(companiaId === undefined ? {} : { companiaId }),
        },
        esquemaGrupo,
      ),
      aGrupo,
    ),
  agregarAlGrupo: (grupoId, { bloqueoId, ...venta }) =>
    convertir(
      cliente.enviar(
        '/api/v1/grupos/{grupoId}/reservas',
        { ...cuerpoDe(venta), ...(bloqueoId === undefined ? {} : { bloqueoId }) },
        esquemaGrupo,
        { parametros: { grupoId } },
      ),
      aGrupo,
    ),
  grupos: () =>
    convertirCon(traducirErrorReservas)(
      cliente.obtener('/api/v1/grupos', esquemaGrupos),
      ({ grupos, hayMas }) => ({ hayMas, grupos: grupos.map((g) => ({ ...g, ...estadia(g) })) }),
    ),
  grupo: (grupoId) =>
    convertirCon(traducirErrorBuscar)(
      cliente.obtener('/api/v1/grupos/{grupoId}', esquemaGrupo, { parametros: { grupoId } }),
      aGrupo,
    ),
});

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
} from './leer-reserva';
import { traducirErrorBuscar, traducirErrorReservas } from './traducir-error-reservas';

const esquemaGrupo = esquemaGrupoDeReserva.extend({
  reservas: z.array(esquemaReserva),
  total: z.string(),
});
const esquemaGrupos = z.object({
  grupos: z.array(
    esquemaGrupoDeReserva.extend({
      entrada: z.string(),
      salida: z.string(),
      habitaciones: z.number(),
    }),
  ),
  hayMas: z.boolean(),
});

const PROPIOS = {
  'grupo.sin_cupo': 'agotada',
  'grupo.id_en_uso': 'id-en-uso',
  'grupo.tope_alcanzado': 'tope',
  'grupo.no_encontrado': 'grupo-no-encontrado',
} as const;
const esPropio = (codigo: string | undefined): codigo is keyof typeof PROPIOS =>
  codigo !== undefined && Object.hasOwn(PROPIOS, codigo);

function traducir(error: ErrorHttp): ErrorGrupo {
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
const convertir = convertirCon(traducir);

const aGrupo = (g: z.infer<typeof esquemaGrupo>): GrupoCompleto => ({
  ...g,
  reservas: g.reservas.map(aReserva),
  total: dinero(g.total),
});
const cuerpoDe = ({ entrada, salida, planId, totalVisto, habitaciones }: PedidoAlGrupo) => ({
  ...{ entrada, salida, planId },
  totalVisto: totalVisto.aTexto(),
  habitaciones: habitaciones.map((h) => ({ ...h })),
});

export const crearGruposHttp = (cliente: ClienteHttp): ServicioGrupos => ({
  crearGrupo: ({ grupoId, responsableId, ...venta }) =>
    convertir(
      cliente.enviar(
        '/api/v1/grupos',
        { grupoId, responsableId, ...cuerpoDe(venta) },
        esquemaGrupo,
      ),
      aGrupo,
    ),
  agregarAlGrupo: (grupoId, venta) =>
    convertir(
      cliente.enviar('/api/v1/grupos/{grupoId}/reservas', cuerpoDe(venta), esquemaGrupo, {
        parametros: { grupoId },
      }),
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

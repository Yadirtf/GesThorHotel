import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioApartadas } from '../aplicacion/puertos/servicio-apartadas';
import type { ErrorApartar } from '../dominio/apartadas';
import { aGrupo, esquemaGrupo, traducirErrorGrupo } from './grupos-http';
import { codigoDe, convertirCon } from './leer-reserva';

const PROPIOS = {
  'bloqueo.no_encontrado': 'apartadas-no-encontradas',
  'bloqueo.id_en_uso': 'id-en-uso',
  'bloqueo.ya_liberado': 'ya-liberadas',
  'bloqueo.cambio_entretanto': 'cambio-entretanto',
  'bloqueo.tope_del_grupo': 'tope-apartadas-grupo',
  'bloqueo.tope_de_la_sede': 'tope-apartadas-sede',
  'bloqueo.plazo_invalido': 'plazo',
  'bloqueo.muy_largo': 'datos',
} as const;
const esPropio = (codigo: string | undefined): codigo is keyof typeof PROPIOS =>
  codigo !== undefined && Object.hasOwn(PROPIOS, codigo);

function traducir(error: ErrorHttp): ErrorApartar {
  const codigo = codigoDe(error);
  return esPropio(codigo)
    ? { tipo: 'rechazada', rechazo: PROPIOS[codigo] }
    : traducirErrorGrupo(error);
}
const convertir = convertirCon(traducir);

export const crearApartadasHttp = (cliente: ClienteHttp): ServicioApartadas => ({
  apartar: ({ habitaciones, ...pedido }) =>
    convertir(
      cliente.enviar(
        '/api/v1/bloqueos',
        { ...pedido, habitaciones: habitaciones.map((h) => ({ ...h })) },
        esquemaGrupo,
      ),
      aGrupo,
    ),
  cambiarPlazo: (bloqueoId, plazo) =>
    convertir(
      cliente.reemplazar('/api/v1/bloqueos/{bloqueoId}/plazo', plazo, esquemaGrupo, {
        parametros: { bloqueoId },
      }),
      aGrupo,
    ),
  liberar: (bloqueoId) =>
    convertir(
      cliente.enviar('/api/v1/bloqueos/{bloqueoId}/liberacion', undefined, esquemaGrupo, {
        parametros: { bloqueoId },
      }),
      aGrupo,
    ),
});

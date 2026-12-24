import { fallo, type Resultado } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioHuespedes } from '../aplicacion/puertos/servicio-huespedes';
import type { ErrorHuespedes } from '../dominio/huespedes';
import {
  esquemaAutorizacion,
  esquemaDocumento,
  esquemaEncontrados,
  esquemaHuesped,
} from './esquemas-huespedes';
import { traducirErrorHuespedes } from './traducir-error-huespedes';

async function traducir<T>(
  respuesta: Promise<Resultado<T, ErrorHttp>>,
): Promise<Resultado<T, ErrorHuespedes>> {
  const r = await respuesta;
  return r.ok ? r : fallo(traducirErrorHuespedes(r.error));
}

const FICHA = '/api/v1/huespedes/{huespedId}';
const COMPANIA = '/api/v1/huespedes/{huespedId}/compania';
const DECISIONES = '/api/v1/huespedes/{huespedId}/autorizaciones';

/** Adaptador HTTP de los huéspedes. Lo que se busca viaja en el cuerpo, nunca en la dirección. */
export function crearServicioHuespedesHttp(cliente: ClienteHttp): ServicioHuespedes {
  const una = (huespedId: string) => ({ parametros: { huespedId } });
  return {
    autorizacion: () =>
      traducir(cliente.obtener('/api/v1/autorizacion-datos', esquemaAutorizacion)),
    definirContacto: (contacto) =>
      traducir(
        cliente.reemplazar('/api/v1/autorizacion-datos/contacto', contacto, esquemaAutorizacion),
      ),
    buscar: (texto) =>
      traducir(cliente.enviar('/api/v1/huespedes/busquedas', { texto }, esquemaEncontrados)),
    buscarPorNombre: (nombre) =>
      traducir(
        cliente.enviar('/api/v1/huespedes/busquedas-por-nombre', { nombre }, esquemaEncontrados),
      ),
    consultar: (id) => traducir(cliente.obtener(FICHA, esquemaHuesped, una(id))),
    registrar: (huespedId, datos, autorizacion) =>
      traducir(
        cliente.enviar('/api/v1/huespedes', { huespedId, ...datos, autorizacion }, esquemaHuesped),
      ),
    corregir: (id, version, cambios) =>
      traducir(cliente.actualizar(FICHA, { version, ...cambios }, esquemaHuesped, una(id))),
    asociar: (id, version, companiaId) =>
      traducir(cliente.reemplazar(COMPANIA, { version, companiaId }, esquemaHuesped, una(id))),
    autorizar: (id, permiso) =>
      traducir(
        cliente.enviar(DECISIONES, { decision: 'otorgada', ...permiso }, esquemaHuesped, una(id)),
      ),
    retirar: (id, canal) =>
      traducir(
        cliente.enviar(DECISIONES, { decision: 'revocada', canal }, esquemaHuesped, una(id)),
      ),
    revelar: (id) =>
      traducir(
        cliente.enviar(
          '/api/v1/huespedes/{huespedId}/documento/revelar',
          undefined,
          esquemaDocumento,
          una(id),
        ),
      ),
  };
}

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ServicioVerificacion } from '../aplicacion/puertos/servicio-verificacion';
import type { ErrorVerificacion, Identidad } from '../dominio/verificacion';
import {
  esquemaCambioIniciado,
  esquemaCodigosNuevos,
  esquemaEstado,
  esquemaSinCuerpo,
} from './esquemas-verificacion';
import { traducirErrorVerificacion } from './traducir-error-verificacion';

const convertir = <T, U>(
  r: Resultado<T, ErrorHttp>,
  transformar: (valor: T) => U,
): Resultado<U, ErrorVerificacion> =>
  r.ok ? exito(transformar(r.valor)) : fallo(traducirErrorVerificacion(r.error));

/** El cuerpo lleva la contraseña y solo uno de los dos códigos, como pide el contrato. */
const cuerpoDe = ({ contrasena, codigo }: Identidad) =>
  codigo.tipo === 'app'
    ? { contrasena, codigo: codigo.codigo }
    : { contrasena, codigoRecuperacion: codigo.codigo };

/** Adaptador HTTP de la verificación (#176). Ninguna respuesta se guarda en caché (no-store en la API). */
export function crearServicioVerificacionHttp(cliente: ClienteHttp): ServicioVerificacion {
  return {
    estado: async () =>
      convertir(await cliente.obtener('/api/v1/cuenta/segundo-factor', esquemaEstado), (v) => ({
        ...v,
        activadaEn: v.activadaEn === null ? null : new Date(v.activadaEn),
      })),
    regenerarCodigos: async (identidad) =>
      convertir(
        await cliente.enviar(
          '/api/v1/cuenta/segundo-factor/codigos',
          cuerpoDe(identidad),
          esquemaCodigosNuevos,
        ),
        (v) => v.codigosRecuperacion,
      ),
    iniciarCambio: async (identidad) =>
      convertir(
        await cliente.enviar(
          '/api/v1/cuenta/segundo-factor/cambio',
          cuerpoDe(identidad),
          esquemaCambioIniciado,
        ),
        ({ desafio, secreto, uri }) => ({ desafio, secreto, uri }),
      ),
    confirmarCambio: async (desafio, codigo) =>
      convertir(
        await cliente.enviar(
          '/api/v1/cuenta/segundo-factor/cambio/confirmar',
          { desafio, codigo },
          esquemaSinCuerpo,
        ),
        () => undefined,
      ),
    restablecer: async (miembroId, identidad) =>
      convertir(
        await cliente.enviar(
          '/api/v1/equipo/{miembroId}/segundo-factor/restablecer',
          cuerpoDe(identidad),
          esquemaSinCuerpo,
          { parametros: { miembroId } },
        ),
        () => undefined,
      ),
  };
}

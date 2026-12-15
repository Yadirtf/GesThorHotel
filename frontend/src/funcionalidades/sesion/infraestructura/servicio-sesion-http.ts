import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { AlmacenTokenAcceso } from '@/compartido/infraestructura/http/token-acceso';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ServicioSesion } from '../aplicacion/puertos/servicio-sesion';
import type { ErrorSesion } from '../dominio/sesion';
import {
  esquemaPerfil,
  esquemaSesionAbierta,
  esquemaSinCuerpo,
  RUTAS_SESION,
} from './esquemas-sesion';
import { traducirErrorSesion } from './traducir-error-sesion';

const CON_COOKIE = { conCookie: true } as const;
type RespuestaSesion = Awaited<ReturnType<ClienteHttp['enviar']>>;

/**
 * Adaptador HTTP de la sesión (ADR-0012). El token de acceso va al almacén en memoria que lee el cliente;
 * el refresh nunca pasa por aquí: viaja en la cookie HttpOnly, y solo a estas rutas.
 */
export function crearServicioSesionHttp(
  cliente: ClienteHttp,
  token: AlmacenTokenAcceso,
): ServicioSesion {
  const guardar = (respuesta: RespuestaSesion): Resultado<Date, ErrorSesion> => {
    const abierta = respuesta.ok ? esquemaSesionAbierta.safeParse(respuesta.valor) : null;
    if (!respuesta.ok || !abierta?.success) {
      token.guardar(null);
      return fallo(respuesta.ok ? { tipo: 'inesperado' } : traducirErrorSesion(respuesta.error));
    }
    const venceEn = new Date(abierta.data.venceEn);
    if (Number.isNaN(venceEn.getTime())) {
      token.guardar(null);
      return fallo({ tipo: 'inesperado' });
    }
    token.guardar(abierta.data.tokenAcceso);
    return exito(venceEn);
  };

  return {
    entrar: async (credenciales) =>
      guardar(
        await cliente.enviar(
          RUTAS_SESION.entrar,
          { ...credenciales },
          esquemaSesionAbierta,
          CON_COOKIE,
        ),
      ),
    renovar: async () =>
      guardar(
        await cliente.enviar(RUTAS_SESION.renovar, undefined, esquemaSesionAbierta, CON_COOKIE),
      ),
    async perfil() {
      const respuesta = await cliente.obtener(RUTAS_SESION.yo, esquemaPerfil);
      return respuesta.ok ? respuesta : fallo(traducirErrorSesion(respuesta.error));
    },
    /** Solo da la sesión por cerrada si el servidor lo confirma (o ya no existía): si no, la cookie seguiría viva. */
    async cerrar() {
      const r = await cliente.enviar(RUTAS_SESION.cerrar, undefined, esquemaSinCuerpo, CON_COOKIE);
      const yaCerrada = !r.ok && r.error.tipo === 'respuesta' && r.error.estado === 401;
      if (!r.ok && !yaCerrada) return fallo(traducirErrorSesion(r.error));
      token.guardar(null);
      return exito(undefined);
    },
  };
}

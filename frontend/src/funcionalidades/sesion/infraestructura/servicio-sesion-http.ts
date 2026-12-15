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

/**
 * Adaptador HTTP de la sesión (ADR-0012). El token de acceso va al almacén en memoria que lee el cliente;
 * el refresh nunca pasa por aquí: viaja en la cookie HttpOnly que solo ve el navegador.
 */
export function crearServicioSesionHttp(
  cliente: ClienteHttp,
  token: AlmacenTokenAcceso,
): ServicioSesion {
  const guardar = (respuesta: Awaited<ReturnType<typeof abrir>>): Resultado<Date, ErrorSesion> => {
    if (!respuesta.ok) {
      token.guardar(null);
      return fallo(traducirErrorSesion(respuesta.error));
    }
    const venceEn = new Date(respuesta.valor.venceEn);
    if (Number.isNaN(venceEn.getTime())) return fallo({ tipo: 'inesperado' });
    token.guardar(respuesta.valor.tokenAcceso);
    return exito(venceEn);
  };
  const abrir = (credenciales: { correo: string; contrasena: string }) =>
    cliente.enviar(RUTAS_SESION.entrar, credenciales, esquemaSesionAbierta);

  return {
    entrar: async (credenciales) => guardar(await abrir({ ...credenciales })),
    renovar: async () =>
      guardar(await cliente.enviar(RUTAS_SESION.renovar, undefined, esquemaSesionAbierta)),
    async perfil() {
      const respuesta = await cliente.obtener(RUTAS_SESION.yo, esquemaPerfil);
      return respuesta.ok ? respuesta : fallo(traducirErrorSesion(respuesta.error));
    },
    async cerrar() {
      token.guardar(null);
      await cliente.enviar(RUTAS_SESION.cerrar, undefined, esquemaSinCuerpo);
    },
  };
}

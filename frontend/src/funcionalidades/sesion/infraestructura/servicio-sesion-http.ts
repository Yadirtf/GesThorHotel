import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { AlmacenTokenAcceso } from '@/compartido/infraestructura/http/token-acceso';
import { exito, fallo } from '@gesthor/dominio';

import type { ServicioSesion } from '../aplicacion/puertos/servicio-sesion';
import type { PasoEntrada } from '../dominio/sesion';
import {
  esquemaPerfil,
  esquemaRespuestaInicio,
  esquemaSesionAbierta,
  esquemaSinCuerpo,
  RUTAS_SESION,
} from './esquemas-sesion';
import { crearPinHttp } from './pin-http';
import { crearSegundoFactorHttp, type GuardarToken } from './segundo-factor-http';
import { traducirErrorSesion } from './traducir-error-sesion';

const CON_COOKIE = { conCookie: true } as const;

/**
 * Adaptador HTTP de la sesión (ADR-0012). El token de acceso va al almacén en memoria que lee el cliente;
 * el refresh nunca pasa por aquí: viaja en la cookie HttpOnly, y solo a estas rutas.
 */
export function crearServicioSesionHttp(
  cliente: ClienteHttp,
  token: AlmacenTokenAcceso,
): ServicioSesion {
  const guardar = crearGuardar(token);

  return {
    async entrar(credenciales) {
      const r = await cliente.enviar(
        RUTAS_SESION.entrar,
        { ...credenciales },
        esquemaRespuestaInicio,
        CON_COOKIE,
      );
      // Un rechazo no toca la sesión que hubiera: con PIN abierto, equivocarse de contraseña no saca a nadie (#66).
      if (!r.ok) return fallo(traducirErrorSesion(r.error));
      const v = r.valor;
      if (v.estado === 'abierta') {
        const abierta = guardar(exito(v));
        return abierta.ok ? exito({ tipo: 'abierta', venceEn: abierta.valor.vence }) : abierta;
      }
      // Sin sesión aún: el token de una sesión anterior en esta pestaña ya no vale.
      token.guardar(null);
      const paso: PasoEntrada =
        v.estado === 'segundo-factor'
          ? { tipo: 'codigo', desafio: v.desafio }
          : { tipo: 'inscribir', desafio: v.desafio, secreto: v.secreto, uri: v.uri };
      return exito(paso);
    },
    ...crearPinHttp(cliente, guardar),
    ...crearSegundoFactorHttp(cliente, guardar),
    async renovar() {
      const r = guardar(
        await cliente.enviar(RUTAS_SESION.renovar, undefined, esquemaSesionAbierta, CON_COOKIE),
      );
      return r.ok ? exito(r.valor.vence) : r;
    },
    confirmar() {
      void cliente.enviar(RUTAS_SESION.confirmar, undefined, esquemaSinCuerpo);
    },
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
    olvidar() {
      token.guardar(null);
    },
  };
}

/** Guarda el token si la respuesta trae uno válido; si no, lo olvida y devuelve el error. */
function crearGuardar(token: AlmacenTokenAcceso): GuardarToken {
  return (respuesta) => {
    if (!respuesta.ok) {
      token.guardar(null);
      return fallo(traducirErrorSesion(respuesta.error));
    }
    const vence = new Date(respuesta.valor.venceEn);
    if (Number.isNaN(vence.getTime())) {
      token.guardar(null);
      return fallo({ tipo: 'inesperado' });
    }
    token.guardar(respuesta.valor.tokenAcceso);
    return exito({ ...respuesta.valor, vence });
  };
}

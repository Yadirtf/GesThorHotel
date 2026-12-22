import { exito, fallo } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioSesion } from '../aplicacion/puertos/servicio-sesion';
import { esquemaPersonas, esquemaSesionAbierta, RUTAS_SESION } from './esquemas-sesion';
import type { GuardarToken } from './segundo-factor-http';
import { traducirErrorSesion } from './traducir-error-sesion';

const CON_COOKIE = { conCookie: true } as const;

/** «¿Quién eres?» y el PIN de un dispositivo compartido (#66). La cookie del dispositivo es la que lo identifica. */
export function crearPinHttp(
  cliente: ClienteHttp,
  guardar: GuardarToken,
): Pick<ServicioSesion, 'personas' | 'entrarConPin'> {
  return {
    async personas() {
      const r = await cliente.obtener(RUTAS_SESION.personas, esquemaPersonas, CON_COOKIE);
      return r.ok ? exito(r.valor.compartido) : fallo(traducirErrorSesion(r.error));
    },
    async entrarConPin(miembroId, pin) {
      const r = guardar(
        await cliente.enviar(
          RUTAS_SESION.pin,
          { miembroId, pin },
          esquemaSesionAbierta,
          CON_COOKIE,
        ),
      );
      return r.ok ? exito(r.valor.vence) : r;
    },
  };
}
